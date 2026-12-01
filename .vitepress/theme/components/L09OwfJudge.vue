<script setup lang="ts">
import { ref, computed } from 'vue'
import { randBits, bitsToStr, toyOwp8, toyOwp4, type Bit } from '../lib/l09'

interface CaseItem {
  id: string
  label: string
  formula: string
  source: string
  isOwf: boolean
  reason: string
  attackDesc: string
  run: (x: Bit[]) => {
    yStr: string
    xPrimeStr: string
    fyPrimeStr: string
    success: boolean
    sameAsX: boolean
  }
}

const CASES: CaseItem[] = [
  {
    id: 'drop-last',
    label: '丢弃末位',
    formula: 'f(x) = x₁‖x₂‖…‖xₙ₋₁',
    source: '课件 P10',
    isOwf: false,
    reason: '不是单向函数！定义只要求输出“任意一个原像” x′ ∈ f⁻¹(y)，不要求还原原始的 x。',
    attackDesc: 'PPT 敌手 A(1ⁿ, y)：直接在 y 末尾补一个 0，输出 x′ := y‖0。',
    run: (x) => {
      const y = x.slice(0, -1)
      const xp: Bit[] = [...y, 0]
      const fxp = xp.slice(0, -1)
      return {
        yStr: bitsToStr(y),
        xPrimeStr: bitsToStr(xp),
        fyPrimeStr: bitsToStr(fxp),
        success: true,
        sameAsX: x[x.length - 1] === 0
      }
    }
  },
  {
    id: 'const-zero',
    label: '常函数 0ⁿ',
    formula: 'f(x) = 0ⁿ',
    source: '课件 P10',
    isOwf: false,
    reason: '不是单向函数！虽然 f(x) 抹去了 x 的全部信息，但所有 n 位串都是 0ⁿ 的原像，随便交一个都算赢。',
    attackDesc: 'PPT 敌手 A(1ⁿ, y)：无视 y，直接输出 x′ := 0ⁿ。',
    run: (x) => {
      const y = x.map(() => 0 as Bit)
      const xp = x.map(() => 0 as Bit)
      return {
        yStr: bitsToStr(y),
        xPrimeStr: bitsToStr(xp),
        fyPrimeStr: bitsToStr(y),
        success: true,
        sameAsX: x.every(b => b === 0)
      }
    }
  },
  {
    id: 'leak-half',
    label: '泄露前半段',
    formula: 'f(x₁‖x₂) = x₁‖g(x₂)',
    source: '课件 P19',
    isOwf: true,
    reason: '是单向函数（假设 g 是 OWF）！尽管前一半比特被完全泄露，但要找到合法原像仍必须求逆 g(x₂)。',
    attackDesc: '敌手虽然一眼看穿 x₁，但对后半段 g(x₂) 只能瞎猜，求逆概率仍被 g 的单向性压在 negl(n) 内。',
    run: (x) => {
      const x1 = x.slice(0, 4)
      const x2 = x.slice(4)
      const gx2 = toyOwp4(x2)
      const guessX2 = randBits(4)
      const gGuess = toyOwp4(guessX2)
      const ok = bitsToStr(gGuess) === bitsToStr(gx2)
      return {
        yStr: `${bitsToStr(x1)} ‖ ${bitsToStr(gx2)}`,
        xPrimeStr: `${bitsToStr(x1)} ‖ ${bitsToStr(guessX2)}`,
        fyPrimeStr: `${bitsToStr(x1)} ‖ ${bitsToStr(gGuess)}`,
        success: ok,
        sameAsX: ok
      }
    }
  },
  {
    id: 'leak-xor',
    label: '附带奇偶位',
    formula: 'f(x) = (g(x), ⊕ᵢ xᵢ)',
    source: '课件 P23',
    isOwf: true,
    reason: '是单向函数（假设 g 是 OWF）！多泄露 1 比特异或和最多把求解 g 的难度降低因子 2，仍不可被 PPT 求逆。',
    attackDesc: '敌手知道全体比特异或和 p，只能随机猜满足奇偶性的 x′，验证 g(x′) 是否等于 g(x)。',
    run: (x) => {
      const gx = toyOwp8(x)
      const parity = (x.reduce((a, b) => a ^ b, 0) & 1) as Bit
      const guess = randBits(8)
      const gParity = (guess.reduce((a, b) => a ^ b, 0) & 1) as Bit
      if (gParity !== parity) guess[7] = (guess[7] ^ 1) as Bit
      const gGuess = toyOwp8(guess)
      const ok = bitsToStr(gGuess) === bitsToStr(gx)
      return {
        yStr: `(${bitsToStr(gx)}, ${parity})`,
        xPrimeStr: bitsToStr(guess),
        fyPrimeStr: `(${bitsToStr(gGuess)}, ${parity})`,
        success: ok,
        sameAsX: ok
      }
    }
  },
  {
    id: 'flip-all',
    label: '按位取反',
    formula: 'f(x) = x ⊕ 1ⁿ',
    source: '补充练习',
    isOwf: false,
    reason: '不是单向函数！按位取反是自身可逆的线性运算，O(n) 时间即可精确还原唯一原像。',
    attackDesc: 'PPT 敌手 A(1ⁿ, y)：输出 x′ := y ⊕ 1ⁿ，成功率恒为 1。',
    run: (x) => {
      const y = x.map(b => (b ^ 1) as Bit)
      const xp = y.map(b => (b ^ 1) as Bit)
      return {
        yStr: bitsToStr(y),
        xPrimeStr: bitsToStr(xp),
        fyPrimeStr: bitsToStr(y),
        success: true,
        sameAsX: true
      }
    }
  }
]

const ci = ref(0)
const cur = computed(() => CASES[ci.value])

// 用户先猜再看
const userGuess = ref<boolean | null>(null)
// 确定性初始样本（SSR 安全，且刻意让丢弃末位时 x_8 = 1，直接演示 x' != x 仍算成功！）
const curX = ref<Bit[]>([1, 0, 1, 1, 0, 1, 0, 1])
const lastRun = ref(CASES[0].run(curX.value))
const trialStats = ref({ total: 1, wins: 1 })

function selectCase(idx: number) {
  ci.value = idx
  userGuess.value = null
  const res = CASES[idx].run(curX.value)
  lastRun.value = res
  trialStats.value = { total: 1, wins: res.success ? 1 : 0 }
}

function runOnce() {
  const x = randBits(8)
  curX.value = x
  const res = cur.value.run(x)
  lastRun.value = res
  trialStats.value.total++
  if (res.success) trialStats.value.wins++
}

function runBatch() {
  let w = 0
  const N = 200
  let last = lastRun.value
  let lx = curX.value
  for (let i = 0; i < N; i++) {
    const x = randBits(8)
    const r = cur.value.run(x)
    if (r.success) w++
    if (i === N - 1) { last = r; lx = x }
  }
  curX.value = lx
  lastRun.value = last
  trialStats.value.total += N
  trialStats.value.wins += w
}
</script>

<template>
  <Widget title="求逆实验 Invert 与“是否单向”辨析器">
    <div class="ctrl">
      <div class="seg">
        <button v-for="(c, i) in CASES" :key="c.id" :class="{ on: ci === i }" @click="selectCase(i)">{{ c.label }}</button>
      </div>
      <span class="src">{{ cur.source }}</span>
    </div>

    <div class="out" style="margin:8px 0">
      <span class="lbl">当前检验的函数（取安全参数 n = 8 演示）</span>
      <b>{{ cur.formula }}</b>
    </div>

    <!-- 先判断再揭晓 -->
    <div class="ctrl">
      <span style="font-size:13.5px;color:var(--ink-2)">先直觉判断：它是单向函数（OWF）吗？</span>
      <button class="btn" :class="{ primary: userGuess === true }" @click="userGuess = true">是 OWF</button>
      <button class="btn" :class="{ primary: userGuess === false }" @click="userGuess = false">不是 OWF</button>
      <span v-if="userGuess !== null" :class="userGuess === cur.isOwf ? 'ok-c' : 'bad-c'" style="font-weight:700;font-size:13.5px">
        {{ userGuess === cur.isOwf ? '判断正确！' : '注意看定义！' }}
      </span>
    </div>

    <div v-if="userGuess !== null" class="out prose" style="margin-bottom:10px">
      <b :class="cur.isOwf ? 'ok-c' : 'bad-c'">{{ cur.isOwf ? '结论：是 OWF' : '结论：不是 OWF' }}</b> — {{ cur.reason }}
      <br><span class="muted">敌手策略：{{ cur.attackDesc }}</span>
    </div>

    <!-- 实验流程 SVG -->
    <svg viewBox="0 0 700 132" style="width:100%;height:auto;display:block;margin:10px 0">
      <defs>
        <marker id="l09j-arr" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" style="fill:var(--ink-2)" />
        </marker>
      </defs>
      <!-- Step 1 -->
      <rect x="8" y="14" width="188" height="104" rx="10" style="fill:var(--prin-bg);stroke:var(--prin);stroke-width:1.4" />
      <text x="102" y="34" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--prin)">① 均匀抽样 x，算 y := f(x)</text>
      <text x="102" y="60" text-anchor="middle" font-size="12.5" style="fill:var(--ink)">x = {{ bitsToStr(curX) }}</text>
      <text x="102" y="84" text-anchor="middle" font-size="12" style="fill:var(--ink-2)">y = {{ lastRun.yStr }}</text>
      <text x="102" y="106" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">平均情况：x 均匀随机</text>

      <line x1="198" y1="66" x2="236" y2="66" style="stroke:var(--ink-2);stroke-width:1.5" marker-end="url(#l09j-arr)" />
      <text x="217" y="58" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">(1ⁿ, y)</text>

      <!-- Step 2 -->
      <rect x="240" y="14" width="196" height="104" rx="10" style="fill:var(--warn-bg);stroke:var(--warn);stroke-width:1.4" />
      <text x="338" y="34" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--warn)">② PPT 敌手 A 输出 x′</text>
      <text x="338" y="66" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--ink)">x′ = {{ lastRun.xPrimeStr }}</text>
      <text x="338" y="96" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">
        {{ lastRun.sameAsX ? 'x′ 恰好等于原始 x' : 'x′ ≠ 原始 x（但这不影响！）' }}
      </text>

      <line x1="438" y1="66" x2="476" y2="66" style="stroke:var(--ink-2);stroke-width:1.5" marker-end="url(#l09j-arr)" />
      <text x="457" y="58" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">x′</text>

      <!-- Step 3 -->
      <rect
        x="480" y="14" width="212" height="104" rx="10"
        :style="{ fill: lastRun.success ? 'var(--ex-bg)' : 'var(--bg2)', stroke: lastRun.success ? 'var(--ex)' : 'var(--line)', strokeWidth: 1.5 }"
      />
      <text x="586" y="34" text-anchor="middle" font-size="12" font-weight="700" :style="{ fill: lastRun.success ? 'var(--ex)' : 'var(--ink-2)' }">③ 检验 f(x′) ≟ y</text>
      <text x="586" y="60" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">f(x′) = {{ lastRun.fyPrimeStr }}</text>
      <text x="586" y="88" text-anchor="middle" font-size="14" font-weight="700" :style="{ fill: lastRun.success ? 'var(--ex)' : 'var(--warn)' }">
        {{ lastRun.success ? '输出 1（求逆成功！）' : '输出 0（求逆失败）' }}
      </text>
      <text x="586" y="108" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">只需任一原像，不必 x′ = x</text>
    </svg>

    <div class="ctrl">
      <button class="btn primary" @click="runOnce">运行一次 Invert 实验</button>
      <button class="btn" @click="runBatch">批量模拟 200 次</button>
      <div class="stats" style="margin:0;margin-left:auto">
        <div class="stat">
          <b :class="trialStats.wins / trialStats.total > 0.2 ? 'bad-c' : 'ok-c'">
            {{ (trialStats.wins / trialStats.total * 100).toFixed(1) }}%
          </b>
          <span>累计成功率（{{ trialStats.wins }} / {{ trialStats.total }}）</span>
        </div>
      </div>
    </div>

    <p class="widget-note" style="margin:0">
      核心要点：在“丢弃末位”里，即使原始 x 的末位是 1、敌手猜的是 0（x′ ≠ x），只要 f(x′) = y 实验就输出 1，因此成功率为 100%——这就是“<b>一个原像就够了</b>（One preimage is enough）”。
    </p>
  </Widget>
</template>
