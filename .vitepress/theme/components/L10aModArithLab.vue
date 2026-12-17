<script setup lang="ts">
import { ref, computed } from 'vue'
import { gcd, mod, modInverse } from '../lib/l10a'

const PRESETS = [
  { label: '课件反例：N=24, b=2（不可逆）', n: 24, b: 2, a: 3, c: 15 },
  { label: '课件正例：N=24, b=5（可逆）', n: 24, b: 5, a: 3, c: 27 },
  { label: '素数模：N=17, b=11', n: 17, b: 11, a: 4, c: 4 },
  { label: '合数模：N=12, b=4（碰撞）', n: 12, b: 4, a: 1, c: 4 },
  { label: '合数模：N=15, b=7（双射）', n: 15, b: 7, a: 2, c: 2 }
]

const N = ref(24)
const b = ref(2)
const aVal = ref(3)
const cVal = ref(15)

const safeN = computed(() => Math.min(28, Math.max(3, Math.trunc(Number(N.value) || 12))))
const safeB = computed(() => mod(Math.trunc(Number(b.value) || 1), safeN.value))

const d = computed(() => gcd(safeB.value, safeN.value))
const invB = computed(() => modInverse(safeB.value, safeN.value))
const isInvertible = computed(() => invB.value !== null)

// 映射 x -> (x * b) mod N
const mapping = computed(() => {
  const n = safeN.value
  const mul = safeB.value
  const list: { x: number; y: number }[] = []
  for (let x = 0; x < n; x++) {
    list.push({ x, y: (x * mul) % n })
  }
  return list
})

// 统计每个输出 y 的原像集合（用于检测碰撞）
const preimages = computed(() => {
  const map = new Map<number, number[]>()
  for (const item of mapping.value) {
    const arr = map.get(item.y) ?? []
    arr.push(item.x)
    map.set(item.y, arr)
  }
  return map
})

const imageSize = computed(() => preimages.value.size)

// 检验消去律：a*b ≡ c*b (mod N) 是否蕴含 a ≡ c (mod N)
const abMod = computed(() => mod(aVal.value * safeB.value, safeN.value))
const cbMod = computed(() => mod(cVal.value * safeB.value, safeN.value))
const prodEq = computed(() => abMod.value === cbMod.value)
const acEq = computed(() => mod(aVal.value, safeN.value) === mod(cVal.value, safeN.value))

// 挑一对碰撞示例（当不可逆时）
const sampleCollision = computed(() => {
  if (isInvertible.value) return null
  const y = mod(aVal.value * safeB.value, safeN.value)
  const arr = preimages.value.get(y) ?? []
  if (arr.length >= 2) return { y, xs: arr }
  for (const [yy, xs] of preimages.value.entries()) {
    if (xs.length >= 2) return { y: yy, xs }
  }
  return null
})

function applyPreset(p: typeof PRESETS[number]) {
  N.value = p.n
  b.value = p.b
  aVal.value = p.a
  cVal.value = p.c
}

function posX(i: number, n: number): number {
  const pad = 28
  const span = 640 - pad * 2
  return n <= 1 ? 320 : pad + (i / (n - 1)) * span
}
</script>

<template>
  <Widget title="模乘法映射与消去律 / 逆元存在性透视器">
    <p class="widget-note">
      观察乘以 b（即 x ↦ b·x mod N）在 ℤ<sub>N</sub> 上的映射：当 gcd(b, N) = 1 时，映射为<b>一一双射</b>，乘法逆元 b⁻¹ 唯一存在且消去律成立；当 gcd(b, N) &gt; 1 时，多个不同输入<b>碰撞</b>到同一输出，导致无法做模除法。
    </p>

    <div class="ctrl">
      <div class="seg">
        <button
          v-for="p in PRESETS"
          :key="p.label"
          :class="{ on: safeN === p.n && safeB === p.b && aVal === p.a && cVal === p.c }"
          @click="applyPreset(p)"
        >
          {{ p.label }}
        </button>
      </div>
    </div>

    <div class="ctrl">
      <label>模数 N = <b>{{ safeN }}</b>
        <input v-model.number="N" type="range" min="4" max="26">
      </label>
      <label>乘数 b = <b>{{ safeB }}</b>
        <input v-model.number="b" type="range" min="1" :max="safeN - 1">
      </label>
    </div>

    <!-- SVG 映射可视化 -->
    <svg viewBox="0 0 640 164" style="width:100%;height:auto;display:block;margin:8px 0">
      <text x="16" y="18" font-size="11" style="fill:var(--ink-3)">输入 x ∈ ℤ{{ safeN }}</text>
      <text x="16" y="156" font-size="11" style="fill:var(--ink-3)">输出 y = [b·x mod {{ safeN }}]</text>

      <!-- 连线 -->
      <line
        v-for="item in mapping"
        :key="'l-' + item.x"
        :x1="posX(item.x, safeN)"
        y1="38"
        :x2="posX(item.y, safeN)"
        y2="126"
        :style="{
          stroke: (item.x === mod(aVal, safeN) || item.x === mod(cVal, safeN))
            ? (isInvertible ? 'var(--ex)' : 'var(--warn)')
            : (isInvertible ? 'var(--prin)' : 'var(--line)'),
          strokeWidth: (item.x === mod(aVal, safeN) || item.x === mod(cVal, safeN)) ? 2.4 : 1.1,
          opacity: (item.x === mod(aVal, safeN) || item.x === mod(cVal, safeN)) ? 0.95 : 0.55
        }"
      />

      <!-- 顶行节点 -->
      <g v-for="x in safeN" :key="'t-' + (x - 1)">
        <circle
          :cx="posX(x - 1, safeN)"
          cy="34"
          :r="safeN > 20 ? 9 : 11"
          :style="{
            fill: (x - 1 === mod(aVal, safeN) || x - 1 === mod(cVal, safeN)) ? 'var(--accent-soft)' : 'var(--vp-c-bg)',
            stroke: (x - 1 === mod(aVal, safeN) || x - 1 === mod(cVal, safeN)) ? 'var(--accent)' : 'var(--line)',
            strokeWidth: (x - 1 === mod(aVal, safeN) || x - 1 === mod(cVal, safeN)) ? 2 : 1
          }"
        />
        <text
          :x="posX(x - 1, safeN)"
          y="38"
          text-anchor="middle"
          :font-size="safeN > 20 ? 9 : 10.5"
          style="fill:var(--ink)"
        >{{ x - 1 }}</text>
      </g>

      <!-- 底行节点 -->
      <g v-for="y in safeN" :key="'b-' + (y - 1)">
        <circle
          :cx="posX(y - 1, safeN)"
          cy="130"
          :r="safeN > 20 ? 9 : 11"
          :style="{
            fill: (preimages.get(y - 1)?.length ?? 0) === 0
              ? 'var(--bg2)'
              : ((preimages.get(y - 1)?.length ?? 0) > 1 ? 'var(--warn-bg)' : 'var(--ex-bg)'),
            stroke: (preimages.get(y - 1)?.length ?? 0) === 0
              ? 'var(--line)'
              : ((preimages.get(y - 1)?.length ?? 0) > 1 ? 'var(--warn)' : 'var(--ex)'),
            strokeWidth: (y - 1 === 1 && isInvertible) ? 2.2 : 1
          }"
        />
        <text
          :x="posX(y - 1, safeN)"
          y="134"
          text-anchor="middle"
          :font-size="safeN > 20 ? 9 : 10.5"
          :style="{
            fill: (preimages.get(y - 1)?.length ?? 0) === 0 ? 'var(--ink-3)' : 'var(--ink)'
          }"
        >{{ y - 1 }}</text>
      </g>
    </svg>

    <div class="stats">
      <div class="stat">
        <b :class="d === 1 ? 'ok-c' : 'bad-c'">{{ d }}</b>
        <span>gcd(b, N) = gcd({{ safeB }}, {{ safeN }})</span>
      </div>
      <div class="stat">
        <b :class="isInvertible ? 'ok-c' : 'bad-c'">{{ isInvertible ? `双射（满覆盖 ${imageSize}/${safeN}）` : `多对一（仅覆盖 ${imageSize}/${safeN}）` }}</b>
        <span>映射性质（每输出有 {{ d }} 个原像或 0 个）</span>
      </div>
      <div class="stat">
        <b :class="isInvertible ? 'ok-c' : 'bad-c'">{{ isInvertible ? `${invB}` : '不存在' }}</b>
        <span>{{ isInvertible ? `唯一逆元 b⁻¹ = ${invB}（因 ${safeB}×${invB} ≡ 1）` : '输出 1 没有任何原像！' }}</span>
      </div>
    </div>

    <div class="ctrl">
      <label>测试消去律：a =
        <input v-model.number="aVal" type="number" class="small-in">
      </label>
      <label>c =
        <input v-model.number="cVal" type="number" class="small-in">
      </label>
    </div>

    <div class="out prose">
      <div>
        a·b mod {{ safeN }} = {{ aVal }}×{{ safeB }} mod {{ safeN }} = <b>{{ abMod }}</b>；
        c·b mod {{ safeN }} = {{ cVal }}×{{ safeB }} mod {{ safeN }} = <b>{{ cbMod }}</b>。
      </div>
      <div style="margin-top:4px">
        <template v-if="prodEq && !acEq">
          <span class="bad-c"><b>消去律失效反例！</b></span>
          虽然 a·b ≡ c·b (mod {{ safeN }}) 成立，但 [a mod {{ safeN }}] = {{ mod(aVal, safeN) }} ≠ {{ mod(cVal, safeN) }} = [c mod {{ safeN }}]！
        </template>
        <template v-else-if="prodEq && acEq">
          <span class="ok-c"><b>同余成立：</b></span>
          a·b ≡ c·b 且 a ≡ c (mod {{ safeN }})。
          <span v-if="isInvertible">由于 b⁻¹ = {{ invB }} 存在，两边同乘 {{ invB }} 必然推出 a ≡ c (mod {{ safeN }})。</span>
          <span v-else-if="sampleCollision">不过 b 不可逆：例如集合 { {{ sampleCollision.xs.join(', ') }} } 乘以 {{ safeB }} 后全部撞到 {{ sampleCollision.y }}！</span>
        </template>
        <template v-else>
          当前 a·b ≢ c·b (mod {{ safeN }})。
          <span v-if="sampleCollision">可试着把 a, c 改成碰撞组 { {{ sampleCollision.xs.slice(0, 3).join(', ') }} } 中任意两个不同的数，观察消去律如何崩塌。</span>
        </template>
      </div>
    </div>
  </Widget>
</template>

<style scoped>
.small-in {
  width: 72px;
  font: 14px var(--vp-font-family-mono);
  color: var(--ink);
  background: var(--vp-c-bg);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 4px 8px;
}
</style>
