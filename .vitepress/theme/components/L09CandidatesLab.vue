<script setup lang="ts">
import { ref, computed } from 'vue'
import { randomPrimeBits, trialFactor, modPowSteps, discreteLogBrute, subsetSumBrute } from '../lib/l09'

const tab = ref<'factor' | 'subset' | 'dlog'>('factor')

// ===== Tab 1: 大整数分解 =====
const fBits = ref(11)
const fP = ref(1307)
const fQ = ref(1613)
const fRes = ref<{ p: number; q: number; steps: number } | null>(null)
const fN = computed(() => fP.value * fQ.value)

function genFactor() {
  fP.value = randomPrimeBits(fBits.value)
  fQ.value = randomPrimeBits(fBits.value)
  fRes.value = null
}
function runFactor() {
  fRes.value = trialFactor(fN.value)
}

// ===== Tab 2: 子集和问题 =====
const ssN = ref(7)
// 确定性高密度初始样例：7 个 7-bit 整数（64..127）
const ssNums = ref<number[]>([73, 109, 85, 118, 67, 94, 121])
const ssSel = ref<boolean[]>([true, false, true, true, false, false, true])
const ssSolveRes = ref<{ mask: number; steps: number } | null>(null)

const ssTarget = computed(() =>
  ssNums.value.reduce((acc, v, i) => (ssSel.value[i] ? acc + v : acc), 0)
)
const ssDensity = computed(() => {
  const mx = Math.max(...ssNums.value, 2)
  return ssNums.value.length / Math.log2(mx)
})

function genSubset() {
  const n = ssN.value
  const lo = 1 << (n - 1)
  const hi = (1 << n) - 1
  const arr: number[] = []
  const sel: boolean[] = []
  let any = false
  for (let i = 0; i < n; i++) {
    arr.push(lo + Math.floor(Math.random() * (hi - lo + 1)))
    const pick = Math.random() < 0.5
    sel.push(pick)
    if (pick) any = true
  }
  if (!any) sel[0] = true
  ssNums.value = arr
  ssSel.value = sel
  ssSolveRes.value = null
}

function toggleSubset(i: number) {
  ssSel.value[i] = !ssSel.value[i]
  ssSolveRes.value = null
}

function runSubset() {
  ssSolveRes.value = subsetSumBrute(ssNums.value, ssTarget.value)
}

function maskToIndices(mask: number, n: number): string {
  const idx: number[] = []
  for (let i = 0; i < n; i++) if ((mask >> i) & 1) idx.push(i + 1)
  return '{' + idx.join(', ') + '}'
}

// ===== Tab 3: 离散对数 =====
const DL_GROUPS = [
  { p: 23, g: 5, label: 'p = 23, g = 5' },
  { p: 47, g: 5, label: 'p = 47, g = 5' },
  { p: 101, g: 2, label: 'p = 101, g = 2' },
  { p: 257, g: 3, label: 'p = 257, g = 3' }
]
const dlIdx = ref(1)
const dlX = ref(29)
const dlBruteRes = ref<{ x: number; steps: number } | null>(null)

const dlGroup = computed(() => DL_GROUPS[dlIdx.value])
const dlFwd = computed(() => modPowSteps(dlGroup.value.g, dlX.value, dlGroup.value.p))
const dlPoints = computed(() => {
  const { p, g } = dlGroup.value
  const pts: { x: number; y: number }[] = []
  let cur = 1
  for (let x = 1; x < p; x++) {
    cur = (cur * g) % p
    pts.push({ x, y: cur })
  }
  return pts
})

function setDlGroup(i: number) {
  dlIdx.value = i
  dlX.value = Math.min(dlX.value, DL_GROUPS[i].p - 2)
  dlBruteRes.value = null
}

function runDlog() {
  dlBruteRes.value = discreteLogBrute(dlGroup.value.g, dlGroup.value.p, dlFwd.value.result)
}
</script>

<template>
  <Widget title="三大候选 OWF 正向易 / 逆向难互动体验">
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: tab === 'factor' }" @click="tab = 'factor'">候选 1：大整数分解</button>
        <button :class="{ on: tab === 'subset' }" @click="tab = 'subset'">候选 2：子集和问题</button>
        <button :class="{ on: tab === 'dlog' }" @click="tab = 'dlog'">候选 3：离散对数</button>
      </div>
    </div>

    <!-- Tab 1: Factoring -->
    <div v-if="tab === 'factor'">
      <p class="widget-note">
        正向计算 f<sub>mult</sub>(x, y) = x · y 只需 O(n²) 位运算；而给定乘积 N 还原两个等长 n 位素数，试除法需要约 2<sup>n/2</sup> 步（即使最先进的数域筛法仍是亚指数时间）。
      </p>
      <div class="ctrl">
        <label>素数位数 n = <b>{{ fBits }}</b> bit
          <input v-model.number="fBits" type="range" min="6" max="15" @change="genFactor">
        </label>
        <button class="btn" @click="genFactor">随机生成一对 {{ fBits }}-bit 素数</button>
        <button class="btn primary" @click="runFactor">试除法求逆分解 N</button>
      </div>
      <div class="stats">
        <div class="stat"><b>{{ fP }} × {{ fQ }}</b><span>两个 {{ fBits }}-bit 素数 (x, y)</span></div>
        <div class="stat"><b>{{ fN.toLocaleString() }}</b><span>正向输出 N = x·y（1 次乘法）</span></div>
        <div class="stat">
          <b :class="fRes ? 'bad-c' : ''">{{ fRes ? `${fRes.steps.toLocaleString()} 次试除` : '—' }}</b>
          <span>{{ fRes ? `分解结果：${fRes.p} × ${fRes.q}` : '点击“试除法求逆”体验逆向开销' }}</span>
        </div>
      </div>
      <p class="widget-note" style="margin:0">
        拖动 n 从 6 到 15，正向永远是一步乘法，试除次数却几乎每增 1 位翻一倍；当 n = 1024（RSA-2048）时，试除步数高达 2<sup>1024</sup>，远超宇宙年龄。
      </p>
    </div>

    <!-- Tab 2: Subset Sum -->
    <div v-else-if="tab === 'subset'">
      <p class="widget-note">
        高密度子集和：取 n 个 n 位整数 x₁,…,xₙ 和下标子集 I ⊆ {1,…,n}，正向只做最多 n 次加法；逆向需在 2ⁿ 个子集中找出和等于 S 的子集 I′。点击下方数字方块可切换是否选入 I：
      </p>
      <div class="ctrl">
        <label>元素个数 n = <b>{{ ssN }}</b>（整数位数同为 {{ ssN }} 位）
          <input v-model.number="ssN" type="range" min="4" max="12" @change="genSubset">
        </label>
        <button class="btn" @click="genSubset">重新随机生成实例</button>
        <button class="btn primary" @click="runSubset">穷举搜索原像 I′</button>
      </div>

      <div class="ss-grid">
        <button
          v-for="(v, i) in ssNums" :key="i"
          class="ss-item" :class="{ on: ssSel[i] }"
          @click="toggleSubset(i)"
        >
          <small>x<sub>{{ i + 1 }}</sub></small>
          <b>{{ v }}</b>
        </button>
      </div>

      <div class="stats">
        <div class="stat"><b>{{ ssTarget }}</b><span>正向和 S = Σ<sub>i∈I</sub> xᵢ（{{ ssSel.filter(Boolean).length }} 次加法）</span></div>
        <div class="stat"><b>{{ ssDensity.toFixed(2) }}</b><span>实例密度 n / log₂(max xᵢ) ≈ 1</span></div>
        <div class="stat">
          <b :class="ssSolveRes ? 'bad-c' : ''">{{ ssSolveRes ? `${ssSolveRes.steps} / ${1 << ssN}` : '—' }}</b>
          <span>{{ ssSolveRes ? `找到 I′ = ${maskToIndices(ssSolveRes.mask, ssNums.length)}` : '点击搜索查看尝试子集数' }}</span>
        </div>
      </div>
      <p class="widget-note" style="margin:0">
        小提示：找到的 I′ 有时与你选的 I <b>不同</b>，但只要子集和同为 S，它依然是合法原像！同时这也说明：f<sub>ss</sub> 的输出必须一并包含 (x₁,…,xₙ, S)，否则敌手可随意编造 x′₁ = S。
      </p>
    </div>

    <!-- Tab 3: Discrete Log -->
    <div v-else>
      <p class="widget-note">
        单向函数族 f<sub>p,g</sub>(x) = g<sup>x</sup> mod p：正向用平方-乘快速幂仅需 O(log x) 次模乘；逆向给定 y 求指数 x，图像杂乱无章，找不到单调性可二分！
      </p>
      <div class="ctrl">
        <div class="seg">
          <button v-for="(grp, i) in DL_GROUPS" :key="grp.p" :class="{ on: dlIdx === i }" @click="setDlGroup(i)">{{ grp.label }}</button>
        </div>
      </div>
      <div class="ctrl">
        <label>秘密指数 x = <b>{{ dlX }}</b>
          <input v-model.number="dlX" type="range" min="1" :max="dlGroup.p - 1" @input="dlBruteRes = null">
        </label>
        <button class="btn primary" @click="runDlog">穷举求离散对数 log<sub>g</sub> y</button>
      </div>

      <!-- 散点图展示伪随机般的跳跃 -->
      <svg viewBox="0 0 640 165" style="width:100%;height:auto;display:block;margin:8px 0">
        <rect x="36" y="10" width="588" height="128" rx="6" style="fill:var(--vp-c-bg);stroke:var(--line)" />
        <text x="330" y="156" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">输入指数 x ∈ {1, …, {{ dlGroup.p - 1 }}}（红点为当前选中的 (x, gˣ mod p)）</text>
        <text x="16" y="76" text-anchor="middle" font-size="11" style="fill:var(--ink-3)" transform="rotate(-90 16 76)">gˣ mod p</text>
        <circle
          v-for="pt in dlPoints" :key="pt.x"
          :cx="44 + (pt.x / dlGroup.p) * 572"
          :cy="132 - (pt.y / dlGroup.p) * 116"
          :r="pt.x === dlX ? 5.2 : (dlGroup.p > 120 ? 1.8 : 2.8)"
          :style="{
            fill: pt.x === dlX ? 'var(--warn)' : 'var(--prin)',
            opacity: pt.x === dlX ? 1 : 0.65
          }"
        />
      </svg>

      <div class="stats">
        <div class="stat"><b>{{ dlFwd.result }}</b><span>正向输出 y = {{ dlGroup.g }}<sup>{{ dlX }}</sup> mod {{ dlGroup.p }}</span></div>
        <div class="stat"><b class="ok-c">{{ dlFwd.mulSteps }} 次模乘</b><span>正向快速幂（x 二进制 {{ dlFwd.bits }}）</span></div>
        <div class="stat">
          <b :class="dlBruteRes ? 'bad-c' : ''">{{ dlBruteRes ? `${dlBruteRes.steps} 次模乘` : '—' }}</b>
          <span>{{ dlBruteRes ? `穷举找回 x = ${dlBruteRes.x}` : '点击对比逆向穷举开销' }}</span>
        </div>
      </div>
    </div>
  </Widget>
</template>

<style scoped>
.ss-grid { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0; }
.ss-item {
  display: inline-flex; flex-direction: column; align-items: center; justify-content: center;
  min-width: 58px; padding: 6px 10px; border-radius: 8px; cursor: pointer;
  border: 1px solid var(--line); background: var(--vp-c-bg); color: var(--ink);
  font-family: var(--vp-font-family-mono); transition: all .15s;
}
.ss-item small { font-size: 11px; color: var(--ink-3); font-family: var(--vp-font-family-base); }
.ss-item b { font-size: 15px; }
.ss-item.on { background: var(--accent); border-color: var(--accent); color: var(--vp-c-bg); }
.ss-item.on small { color: var(--vp-c-bg); opacity: 0.85; }
</style>
