<script setup lang="ts">
import { ref, computed } from 'vue'
import { toyHashStr, toHex } from '../lib/l08'

type Notion = 'cr' | '2nd' | 'pre'
const notion = ref<Notion>('cr')
const bits = ref(8) // 4, 6, 8 位（空间 16, 64, 256）
const seed = ref(0x51a7)
const relStep = ref<'cr2' | '2pre' | 'rev'>('cr2')

const META: Record<Notion, {
  name: string
  en: string
  given: string
  goal: string
  win: string
  genericCost: string
}> = {
  cr: {
    name: '抗碰撞（CR）',
    en: 'Collision Resistance',
    given: '公开键 s',
    goal: '自由任选两个不同输入 x ≠ x′',
    win: 'Hˢ(x) = Hˢ(x′) 且 x ≠ x′',
    genericCost: '约 2^(l/2) 次（生日攻击）'
  },
  '2nd': {
    name: '次原像抵抗（2nd-PR）',
    en: 'Second-Preimage / Target-Collision Resistance',
    given: '公开键 s，以及挑战者随机选定的 x',
    goal: '找另一个 x′ ≠ x 撞上已锁定的 Hˢ(x)',
    win: 'Hˢ(x′) = Hˢ(x) 且 x′ ≠ x',
    genericCost: '约 2^l 次（无法利用两两配对）'
  },
  pre: {
    name: '原像抵抗（PR）',
    en: 'Preimage Resistance（单向性）',
    given: '公开键 s，以及挑战者给定的目标摘要 y',
    goal: '逆推出任意一个原像 x',
    win: 'Hˢ(x) = y',
    genericCost: '约 2^l 次（暴力枚举）'
  }
}

const cur = computed(() => META[notion.value])
const N = computed(() => 1 << bits.value)

// 挑战者生成的固定目标（根据 bits/seed 确定性初始化，避免 SSR 不一致）
const targetX = computed(() => `msg_${(seed.value & 0xff).toString(16)}`)
const targetY = computed(() => toyHashStr(targetX.value, bits.value, seed.value))

interface TrialResult {
  queries: number
  found: boolean
  a: string
  b: string
  digest: number
  log: string
}

const result = ref<TrialResult | null>(null)

function newKey() {
  seed.value = (seed.value * 1664525 + 1013904223) >>> 0
  result.value = null
}

function runAttack() {
  const b = bits.value
  const s = seed.value
  const maxQ = Math.min(2000, N.value * 4)

  if (notion.value === 'cr') {
    const seen = new Map<number, string>()
    for (let i = 1; i <= maxQ; i++) {
      const cand = `m_${i}`
      const h = toyHashStr(cand, b, s)
      const prev = seen.get(h)
      if (prev !== undefined && prev !== cand) {
        result.value = {
          queries: i,
          found: true,
          a: prev,
          b: cand,
          digest: h,
          log: `仅查询 ${i} 次（√2^${b} = ${Math.round(Math.sqrt(N.value))}）就撞出碰撞：Hˢ("${prev}") = Hˢ("${cand}") = 0x${toHex(h, b)}`
        }
        return
      }
      seen.set(h, cand)
    }
    result.value = { queries: maxQ, found: false, a: '', b: '', digest: 0, log: `在 ${maxQ} 次查询内未找到碰撞。` }
    return
  }

  const ty = targetY.value
  const tx = targetX.value
  for (let i = 1; i <= maxQ; i++) {
    const cand = `try_${i}`
    if (cand === tx) continue
    const h = toyHashStr(cand, b, s)
    if (h === ty) {
      result.value = {
        queries: i,
        found: true,
        a: notion.value === '2nd' ? tx : `目标 y = 0x${toHex(ty, b)}`,
        b: cand,
        digest: h,
        log: notion.value === '2nd'
          ? `查询 ${i} 次（期望约 2^${b} = ${N.value} 次）才撞上固定目标 x="${tx}"：Hˢ("${cand}") = 0x${toHex(h, b)}`
          : `查询 ${i} 次（期望约 2^${b} = ${N.value} 次）才找到原像：Hˢ("${cand}") = y = 0x${toHex(h, b)}`
      }
      return
    }
  }
  result.value = {
    queries: maxQ,
    found: false,
    a: tx,
    b: '',
    digest: ty,
    log: `尝试 ${maxQ} 次仍未命中固定目标 0x${toHex(ty, b)}（空间大小 2^${b} = ${N.value}）。换把钥匙或再试一次看看！`
  }
}

const REL_DESC: Record<'cr2' | '2pre' | 'rev', { title: string; body: string }> = {
  cr2: {
    title: '证明：CR ⇒ 2nd-PR（归约）',
    body: '假设存在 PPT 敌手 A 能攻破 2nd-PR（给定 s 和随机 x，能找出 x′ ≠ x 使 Hˢ(x′)=Hˢ(x)）。构造碰撞敌手 B(s)：自己均匀选一个 x，把 (s, x) 交给 A，拿到 x′ 后直接输出 (x, x′)。只要 A 成功，(x, x′) 就是一对合法碰撞！因此若 H 是 CR，则必为 2nd-PR。'
  },
  '2pre': {
    title: '证明：2nd-PR ⇒ PR（压缩函数设定下的直观归约）',
    body: '设 H 是真正压缩的（输入空间远大于输出空间，绝大多数输出都有至少 2 个原像）。若 A 能攻破 PR（给定 s, y 能找到原像），构造 2nd-PR 敌手 B(s, x)：算 y = Hˢ(x) 交给 A，A 返回原像 x′。因为 H(x) 对应的原像不止一个，x′ ≠ x 的概率至少为 1/2（若输入远长于输出则接近 1），于是 B 以不可忽略概率找到次原像！'
  },
  rev: {
    title: '反方向均不成立：PR ⇏ 2nd-PR ⇏ CR',
    body: '① 满足 PR 但不满足 2nd-PR：把单向函数改造成 H(x) = H₀(x 去掉最后一位)，任意 x 翻转末位立刻得到次原像 x′，但逆推 y 仍然困难。② 满足 2nd-PR 但不满足 CR：设 H₀ 抗碰撞，构造 H′：仅对特例 x₀=0^n、x₁=1^n 强行输出全 0，其余照常。敌手一眼就输出碰撞 (0^n, 1^n)，但随机给的 x 几乎不可能刚好是 0^n 或 1^n，故仍满足 2nd-PR。'
  }
}
</script>

<template>
  <Widget title="三层安全定义实验台：CR ⇒ 2nd-PR ⇒ PR">
    <p class="widget-note">切换三种安全实验，观察“挑战者给什么、敌手能选什么”的差异，并用同一把玩具哈希函数亲手运行搜索，感受 <b>2<sup>l/2</sup> vs 2<sup>l</sup></b> 的难度鸿沟。</p>

    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: notion === 'cr' }" @click="notion = 'cr'; result = null">抗碰撞 CR</button>
        <button :class="{ on: notion === '2nd' }" @click="notion = '2nd'; result = null">次原像抵抗 2nd-PR</button>
        <button :class="{ on: notion === 'pre' }" @click="notion = 'pre'; result = null">原像抵抗 PR</button>
      </div>
      <label>输出长度 l = <b>{{ bits }}</b> 位（空间 2<sup>{{ bits }}</sup> = {{ N }}）
        <select v-model.number="bits" @change="result = null">
          <option :value="4">4 位（空间 16）</option>
          <option :value="6">6 位（空间 64）</option>
          <option :value="8">8 位（空间 256）</option>
        </select>
      </label>
    </div>

    <!-- 游戏示意图 SVG -->
    <svg viewBox="0 0 680 148" style="width:100%;height:auto;display:block;margin:8px 0">
      <defs>
        <marker id="l08sn-arr" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" style="fill:var(--ink-3)" />
        </marker>
      </defs>
      <rect x="14" y="14" width="190" height="118" rx="10" style="fill:var(--prin-bg);stroke:var(--prin)" stroke-width="1.5" />
      <text x="109" y="38" text-anchor="middle" font-size="13.5" font-weight="700" style="fill:var(--prin)">挑战者 C</text>
      <text x="109" y="62" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">s ← Gen(1ⁿ)</text>
      <text v-if="notion === 'cr'" x="109" y="84" text-anchor="middle" font-size="11.5" style="fill:var(--ink-3)">不固定任何目标消息</text>
      <text v-if="notion === '2nd'" x="109" y="84" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">随机选定 x = "{{ targetX }}"</text>
      <text v-if="notion === 'pre'" x="109" y="84" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">随机选定 y = 0x{{ toHex(targetY, bits) }}</text>
      <text x="109" y="114" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">检查：{{ cur.win }}</text>

      <line x1="208" y1="50" x2="452" y2="50" style="stroke:var(--accent)" stroke-width="1.8" marker-end="url(#l08sn-arr)" />
      <text x="330" y="42" text-anchor="middle" font-size="12" font-weight="600" style="fill:var(--accent)">发送：{{ cur.given }}</text>

      <line x1="452" y1="98" x2="208" y2="98" style="stroke:var(--warn)" stroke-width="1.8" marker-end="url(#l08sn-arr)" />
      <text x="330" y="90" text-anchor="middle" font-size="12" font-weight="600" style="fill:var(--warn)">
        {{ notion === 'cr' ? '输出一对 (x, x′)' : (notion === '2nd' ? '输出 x′ ≠ x' : '输出原像 x') }}
      </text>
      <text x="330" y="116" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">通用攻击代价：{{ cur.genericCost }}</text>

      <rect x="458" y="14" width="208" height="118" rx="10" style="fill:var(--warn-bg);stroke:var(--warn)" stroke-width="1.5" />
      <text x="562" y="38" text-anchor="middle" font-size="13.5" font-weight="700" style="fill:var(--warn)">PPT 敌手 A</text>
      <text x="562" y="64" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">可自行无限本地计算 Hˢ(·)</text>
      <text x="562" y="88" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">{{ notion === 'cr' ? '自由度最高（任意配对）' : (notion === '2nd' ? '目标已被 x 锁死' : '连参考原像都没有') }}</text>
      <text x="562" y="114" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">当前键 s = 0x{{ toHex(seed, 16) }}</text>
    </svg>

    <div class="ctrl">
      <button class="btn primary" @click="runAttack">▶ 运行暴力/碰撞搜索</button>
      <button class="btn" @click="newKey">🎲 重新运行 Gen(1ⁿ) 换键 s</button>
    </div>

    <div class="out prose" style="margin-top:8px">
      <span class="lbl">{{ cur.name }}（{{ cur.en }}）· 实验结果</span>
      <div v-if="result" :class="result.found ? 'ok-c' : 'bad-c'">{{ result.log }}</div>
      <div v-else class="muted">点击“运行暴力/碰撞搜索”，比较 CR（约 {{ Math.round(Math.sqrt(N)) }} 次）与 2nd-PR / PR（约 {{ N }} 次）的实际查询量。</div>
    </div>

    <div class="ctrl" style="margin-top:14px">
      <span style="font-size:13px;font-weight:700;color:var(--ink-2)">强弱阶梯点击查看证明：</span>
      <div class="seg">
        <button :class="{ on: relStep === 'cr2' }" @click="relStep = 'cr2'">CR ⇒ 2nd-PR</button>
        <button :class="{ on: relStep === '2pre' }" @click="relStep = '2pre'">2nd-PR ⇒ PR</button>
        <button :class="{ on: relStep === 'rev' }" @click="relStep = 'rev'">为何逆向不成立？</button>
      </div>
    </div>
    <div class="out prose">
      <span class="lbl">{{ REL_DESC[relStep].title }}</span>
      {{ REL_DESC[relStep].body }}
    </div>
  </Widget>
</template>
