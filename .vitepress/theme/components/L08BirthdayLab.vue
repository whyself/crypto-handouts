<script setup lang="ts">
import { ref, computed } from 'vue'
import { birthdayExact, birthdayUpperBound, birthdayLowerBound } from '../lib/l08'

type Mode = 'days' | 'hash'
const mode = ref<Mode>('days')

// 模式 1：365 天生日问题
const kPeople = ref(23)

// 模式 2：l 位哈希函数（N = 2^l）
const bits = ref(32)       // l ∈ [6, 256]
const logQ = ref(16)       // log2(q) ∈ [0, bits]
const qHash = computed(() => Math.max(1, Math.round(2 ** logQ.value)))
const NHash = computed(() => 2 ** bits.value)

const curExact = computed(() =>
  mode.value === 'days'
    ? birthdayExact(365, kPeople.value)
    : birthdayExact(NHash.value, qHash.value)
)
const curUpper = computed(() =>
  mode.value === 'days'
    ? birthdayUpperBound(365, kPeople.value)
    : birthdayUpperBound(NHash.value, qHash.value)
)
const curLower = computed(() =>
  mode.value === 'days'
    ? birthdayLowerBound(365, kPeople.value)
    : birthdayLowerBound(NHash.value, qHash.value)
)
const isLinearLower = computed(() =>
  mode.value === 'days'
    ? kPeople.value <= Math.sqrt(2 * 365)
    : qHash.value <= Math.sqrt(2 * NHash.value)
)

// SVG 曲线绘制
const W = 680, H = 195, X0 = 44, Y0 = 166, PLOT_H = 142, PLOT_W = W - X0 - 18

const xsDays = (k: number) => X0 + (k / 100) * PLOT_W
const xsHash = (lg: number) => X0 + (lg / bits.value) * PLOT_W
const ys = (v: number) => Y0 - Math.max(0, Math.min(1, v)) * PLOT_H

const exactPath = computed(() => {
  const pts: string[] = []
  if (mode.value === 'days') {
    for (let k = 1; k <= 100; k++) {
      pts.push(`${xsDays(k).toFixed(1)},${ys(birthdayExact(365, k)).toFixed(1)}`)
    }
  } else {
    for (let i = 0; i <= 120; i++) {
      const lg = (i / 120) * bits.value
      pts.push(`${xsHash(lg).toFixed(1)},${ys(birthdayExact(NHash.value, 2 ** lg)).toFixed(1)}`)
    }
  }
  return 'M' + pts.join(' L')
})

const upperPath = computed(() => {
  const pts: string[] = []
  if (mode.value === 'days') {
    for (let k = 1; k <= 100; k++) {
      pts.push(`${xsDays(k).toFixed(1)},${ys(birthdayUpperBound(365, k)).toFixed(1)}`)
    }
  } else {
    for (let i = 0; i <= 120; i++) {
      const lg = (i / 120) * bits.value
      pts.push(`${xsHash(lg).toFixed(1)},${ys(birthdayUpperBound(NHash.value, 2 ** lg)).toFixed(1)}`)
    }
  }
  return 'M' + pts.join(' L')
})

function fmtProb(p: number): string {
  if (p === 0) return '0'
  if (p >= 0.0001) return (p * 100).toFixed(2) + '%'
  const e = Math.floor(Math.log2(p))
  return `≈ 2^${e}`
}

// 蒙特卡洛模拟实验
const simRes = ref<{ trials: number; rate: number } | null>(null)
const canSim = computed(() => mode.value === 'days' || (bits.value <= 20 && qHash.value <= 4096))

function runMonteCarlo() {
  const T = 1000
  const N = mode.value === 'days' ? 365 : NHash.value
  const q = mode.value === 'days' ? kPeople.value : qHash.value
  let hits = 0
  for (let t = 0; t < T; t++) {
    const seen = new Set<number>()
    let coll = false
    for (let i = 0; i < q; i++) {
      const v = Math.floor(Math.random() * N)
      if (seen.has(v)) { coll = true; break }
      seen.add(v)
    }
    if (coll) hits++
  }
  simRes.value = { trials: T, rate: hits / T }
}

const PRESETS = [
  { name: 'MD5 (128位)', l: 128 },
  { name: 'SHA-1 (160位)', l: 160 },
  { name: 'SHA-256 (256位)', l: 256 },
  { name: '小实验 (12位)', l: 12 }
]
function applyPreset(l: number) {
  mode.value = 'hash'
  bits.value = l
  logQ.value = Math.round(l / 2)
  simRes.value = null
}
</script>

<template>
  <Widget title="生日攻击与通用碰撞界：为什么 l 位哈希只有 l/2 位抗碰撞安全？">
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: mode === 'days' }" @click="mode = 'days'; simRes = null">① 经典生日问题（N = 365）</button>
        <button :class="{ on: mode === 'hash' }" @click="mode = 'hash'; simRes = null">② l 位哈希函数（N = 2^l）</button>
      </div>
      <template v-if="mode === 'hash'">
        <button v-for="p in PRESETS" :key="p.name" class="btn" @click="applyPreset(p.l)">{{ p.name }}</button>
      </template>
    </div>

    <div v-if="mode === 'days'" class="ctrl">
      <label>房间人数 q = <b>{{ kPeople }}</b> 人
        <input v-model.number="kPeople" type="range" min="2" max="100" @input="simRes = null">
      </label>
      <button class="btn" @click="kPeople = 23; simRes = null">q = 23 (50.7%)</button>
      <button class="btn" @click="kPeople = 46; simRes = null">q = 46 (94.8%)</button>
      <button class="btn" @click="kPeople = 57; simRes = null">q = 57 (99.0%)</button>
    </div>

    <div v-else class="ctrl">
      <label>摘要长度 l = <b>{{ bits }}</b> 位
        <input v-model.number="bits" type="range" min="6" max="256" step="2" @input="logQ = Math.min(logQ, bits); simRes = null">
      </label>
      <label>查询次数 q = <b>2<sup>{{ logQ }}</sup></b>
        <input v-model.number="logQ" type="range" min="1" :max="bits" step="0.5" @input="simRes = null">
      </label>
    </div>

    <svg :viewBox="`0 0 ${W} ${H}`" style="width:100%;height:auto;display:block">
      <!-- 坐标轴 -->
      <line :x1="X0" :y1="Y0" :x2="W - 14" :y2="Y0" style="stroke:var(--ink-3)" />
      <line :x1="X0" :y1="ys(1)" :x2="X0" :y2="Y0" style="stroke:var(--ink-3)" />
      <text :x="X0 - 6" :y="ys(1) + 4" font-size="10" text-anchor="end" style="fill:var(--ink-3)">100%</text>
      <text :x="X0 - 6" :y="ys(0.5) + 4" font-size="10" text-anchor="end" style="fill:var(--ink-3)">50%</text>
      <text :x="X0 - 6" :y="Y0 + 4" font-size="10" text-anchor="end" style="fill:var(--ink-3)">0%</text>

      <!-- 50% 辅助横线 -->
      <line :x1="X0" :y1="ys(0.5)" :x2="W - 14" :y2="ys(0.5)" style="stroke:var(--line)" stroke-dasharray="3 3" />

      <!-- 关键竖线 -->
      <template v-if="mode === 'days'">
        <line :x1="xsDays(23)" :y1="ys(1)" :x2="xsDays(23)" :y2="Y0" style="stroke:var(--warn)" stroke-dasharray="4 4" />
        <text :x="xsDays(23) + 4" :y="ys(1) + 12" font-size="10.5" style="fill:var(--warn)">q=23 (&gt;50%)</text>
        <line :x1="xsDays(57)" :y1="ys(1)" :x2="xsDays(57)" :y2="Y0" style="stroke:var(--prin)" stroke-dasharray="4 4" />
        <text :x="xsDays(57) + 4" :y="ys(1) + 12" font-size="10.5" style="fill:var(--prin)">q=57 (&gt;99%)</text>
      </template>
      <template v-else>
        <line :x1="xsHash(bits / 2)" :y1="ys(1)" :x2="xsHash(bits / 2)" :y2="Y0" style="stroke:var(--warn)" stroke-dasharray="4 4" />
        <text :x="xsHash(bits / 2) + 5" :y="ys(1) + 12" font-size="11" style="fill:var(--warn)">生日界 q = 2^(l/2) = 2^{{ bits / 2 }}</text>
      </template>

      <!-- 上界曲线与精确曲线 -->
      <path :d="upperPath" style="fill:none;stroke:var(--prin)" stroke-width="1.5" stroke-dasharray="5 4" />
      <path :d="exactPath" style="fill:none;stroke:var(--accent)" stroke-width="2.4" />

      <!-- 当前点 -->
      <circle
        :cx="mode === 'days' ? xsDays(kPeople) : xsHash(logQ)"
        :cy="ys(curExact)"
        r="5"
        style="fill:var(--accent)"
      />

      <!-- 底部坐标轴说明 -->
      <text :x="X0 + 4" :y="Y0 + 18" font-size="10.5" style="fill:var(--accent)">实线：精确碰撞概率 P(N, q)</text>
      <text :x="X0 + 180" :y="Y0 + 18" font-size="10.5" style="fill:var(--prin)">虚线：联合界上界 q(q−1)/(2N)</text>
      <text :x="W - 14" :y="Y0 + 18" font-size="10.5" text-anchor="end" style="fill:var(--ink-3)">
        {{ mode === 'days' ? '人数 q（0 → 100）' : `log₂ q（0 → ${bits}）` }}
      </text>
    </svg>

    <div class="stats">
      <div class="stat"><b style="color:var(--accent)">{{ fmtProb(curExact) }}</b><span>精确碰撞概率</span></div>
      <div class="stat"><b>{{ fmtProb(curUpper) }}</b><span>上界 q(q−1)/(2N)</span></div>
      <div class="stat">
        <b>{{ fmtProb(curLower) }}</b>
        <span>{{ isLinearLower ? '线性下界 q(q−1)/(4N)' : '紧指数下界 1 − e^(−q(q−1)/2N)' }}</span>
      </div>
      <div class="stat">
        <b>{{ mode === 'days' ? '365 + 1' : `2^${bits} + 1` }}</b>
        <span>鸽巢原理 100% 碰撞所需次数</span>
      </div>
    </div>

    <div class="ctrl">
      <button class="btn primary" :disabled="!canSim" @click="runMonteCarlo">🎲 蒙特卡洛模拟 1000 次</button>
      <span v-if="!canSim" class="muted" style="font-size:13px">（实时模拟仅在 N = 365 或 l ≤ 20 且 q ≤ 4096 时启用）</span>
      <span v-if="simRes" style="font-size:13.5px">
        实测碰撞率：<b style="color:var(--ex)">{{ (simRes.rate * 100).toFixed(1) }}%</b>
        （{{ Math.round(simRes.rate * simRes.trials) }} / {{ simRes.trials }} 次出现碰撞，理论值 {{ fmtProb(curExact) }}）
      </span>
    </div>
  </Widget>
</template>

<style scoped>
.btn:disabled { opacity: .45; cursor: not-allowed; }
</style>
