<script setup lang="ts">
import { ref, computed } from 'vue'
import { mod, modPow, znStar, crtTwo, crtMulti } from '../lib/l10b'

const mode = ref<'iso' | 'inv'>('iso')

// ===== 模式 A：同构映射与快捷运算 =====
const ISO_PAIRS = [
  { p: 5, q: 3, label: 'Z₁₅* ≃ Z₅* × Z₃*' },
  { p: 7, q: 3, label: 'Z₂₁* ≃ Z₇* × Z₃*' },
  { p: 5, q: 7, label: 'Z₃₅* ≃ Z₅* × Z₇*' }
]
const pairIdx = ref(0)
const isoP = computed(() => ISO_PAIRS[pairIdx.value].p)
const isoQ = computed(() => ISO_PAIRS[pairIdx.value].q)
const isoN = computed(() => isoP.value * isoQ.value)

const starElements = computed(() =>
  znStar(isoN.value).map((x) => ({
    x,
    xp: mod(x, isoP.value),
    xq: mod(x, isoQ.value)
  }))
)

const opKind = ref<'mul' | 'pow'>('mul')
const opA = ref(2)
const opB = ref(11)
const opExp = ref(54)
const highlightX = ref<number | null>(7)

function selectPair(idx: number) {
  pairIdx.value = idx
  const els = znStar(ISO_PAIRS[idx].p * ISO_PAIRS[idx].q)
  opA.value = els[1] ?? 1
  opB.value = els[Math.min(5, els.length - 1)] ?? 1
  highlightX.value = null
}

function applyPreset(kind: 'ex825' | 'ex826' | 'ex827') {
  pairIdx.value = 0
  if (kind === 'ex825') {
    opKind.value = 'mul'
    opA.value = 2
    opB.value = 11
    highlightX.value = 7
  } else if (kind === 'ex826') {
    opKind.value = 'mul'
    opA.value = 14
    opB.value = 13
    highlightX.value = 2
  } else {
    opKind.value = 'pow'
    opA.value = 11
    opExp.value = 54
    highlightX.value = 1
  }
}

const calcResult = computed(() => {
  const p = isoP.value
  const q = isoQ.value
  const N = isoN.value
  const ap = mod(opA.value, p)
  const aq = mod(opA.value, q)
  if (opKind.value === 'mul') {
    const bp = mod(opB.value, p)
    const bq = mod(opB.value, q)
    const direct = mod(opA.value * opB.value, N)
    const rp = mod(ap * bp, p)
    const rq = mod(aq * bq, q)
    return {
      direct,
      ap, aq, bp, bq, rp, rq,
      lhsText: `${opA.value} × ${opB.value} mod ${N} = ${direct}`,
      crtStep: `(${ap}, ${aq}) × (${bp}, ${bq}) = ([${ap}·${bp} mod ${p}], [${aq}·${bq} mod ${q}]) = (${rp}, ${rq})`
    }
  } else {
    const direct = modPow(opA.value, opExp.value, N)
    const rp = modPow(ap, opExp.value, p)
    const rq = modPow(aq, opExp.value, q)
    // 显示优雅的对称代表元（例如 11 mod 3 = 2 ≡ -1）
    const aqSym = aq === q - 1 ? '-1' : String(aq)
    return {
      direct,
      ap, aq, bp: 0, bq: 0, rp, rq,
      lhsText: `${opA.value}^${opExp.value} mod ${N} = ${direct}`,
      crtStep: `([${ap}^${opExp.value} mod ${p}], [(${aqSym})^${opExp.value} mod ${q}]) = (${rp}, ${rq})`
    }
  }
})

// ===== 模式 B：CRT 逆映射 f^{-1} =====
const invSubMode = ref<'two' | 'sunzi'>('two')
const invP = ref(5)
const invQ = ref(7)
const invXp = ref(4)
const invXq = ref(3)

const TWO_PRESETS = [
  { p: 5, q: 7, xp: 4, xq: 3, label: '例 8.30: (4,3) mod (5,7)' },
  { p: 5, q: 3, xp: 2, xq: 2, label: '例 8.26: (2,2) mod (5,3)' },
  { p: 7, q: 11, xp: 5, xq: 9, label: '练习: (5,9) mod (7,11)' }
]

function loadTwoPreset(pr: typeof TWO_PRESETS[number]) {
  invP.value = pr.p
  invQ.value = pr.q
  invXp.value = pr.xp
  invXq.value = pr.xq
}

const twoRes = computed(() => crtTwo(invP.value, invQ.value, invXp.value, invXq.value))

// 孙子算经三因子
const szR1 = ref(2)
const szR2 = ref(3)
const szR3 = ref(2)
const sunziRes = computed(() => crtMulti([szR1.value, szR2.value, szR3.value], [3, 5, 7]))
</script>

<template>
  <Widget title="中国剩余定理（CRT）同构映射与逆映射工作台">
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: mode === 'iso' }" @click="mode = 'iso'">① 群同构与快捷运算（例 8.25–8.27）</button>
        <button :class="{ on: mode === 'inv' }" @click="mode = 'inv'">② CRT 逆映射 f⁻¹（例 8.30 与孙子算经）</button>
      </div>
    </div>

    <!-- 模式 A -->
    <div v-if="mode === 'iso'">
      <p class="widget-note">
        当 gcd(p, q) = 1 且 N = pq 时，f(x) = ([x mod p], [x mod q]) 建立 Z<sub>N</sub>* ≃ Z<sub>p</sub>* × Z<sub>q</sub>* 的双射同构。在两路小模数下并行运算再映回，结果与直接模 N 完全一致。
      </p>
      <div class="ctrl">
        <div class="seg">
          <button
            v-for="(pr, i) in ISO_PAIRS" :key="pr.label"
            :class="{ on: pairIdx === i }"
            @click="selectPair(i)"
          >{{ pr.label }}</button>
        </div>
        <button class="btn" @click="applyPreset('ex825')">例 8.25: 2×11</button>
        <button class="btn" @click="applyPreset('ex826')">例 8.26: 14×13</button>
        <button class="btn" @click="applyPreset('ex827')">例 8.27: 11⁵⁴</button>
      </div>

      <div class="ctrl">
        <div class="seg">
          <button :class="{ on: opKind === 'mul' }" @click="opKind = 'mul'">乘法 a × b mod N</button>
          <button :class="{ on: opKind === 'pow' }" @click="opKind = 'pow'">幂运算 aᵏ mod N</button>
        </div>
        <label>a =
          <select v-model.number="opA">
            <option v-for="item in starElements" :key="item.x" :value="item.x">{{ item.x }}</option>
          </select>
        </label>
        <label v-if="opKind === 'mul'">b =
          <select v-model.number="opB">
            <option v-for="item in starElements" :key="item.x" :value="item.x">{{ item.x }}</option>
          </select>
        </label>
        <label v-else>指数 k = <b>{{ opExp }}</b>
          <input v-model.number="opExp" type="range" min="1" max="100">
        </label>
      </div>

      <div class="out" style="margin-bottom:10px">
        <span class="lbl">路径 1 · 直接在 Z<sub>{{ isoN }}</sub>* 中计算</span>
        <div>{{ calcResult.lhsText }} &nbsp;→&nbsp; f({{ calcResult.direct }}) = <b>({{ calcResult.rp }}, {{ calcResult.rq }})</b></div>
      </div>
      <div class="out" style="margin-bottom:12px">
        <span class="lbl">路径 2 · 经同构 f 拆成 Z<sub>{{ isoP }}</sub>* × Z<sub>{{ isoQ }}</sub>* 并行计算</span>
        <div>{{ calcResult.crtStep }} &nbsp;↔&nbsp; <b>{{ calcResult.direct }}</b> ∈ Z<sub>{{ isoN }}</sub>*</div>
      </div>

      <p class="widget-note" style="margin-bottom:6px">
        完整双射表（共 {{ starElements.length }} 个元素，橙色高亮当前运算结果，点击任意卡片高亮查看）：
      </p>
      <div class="crt-grid">
        <button
          v-for="item in starElements" :key="item.x"
          class="crt-card"
          :class="{
            res: item.x === calcResult.direct,
            pick: item.x === highlightX && item.x !== calcResult.direct
          }"
          @click="highlightX = item.x"
        >
          <b>{{ item.x }}</b>
          <small>↔ ({{ item.xp }}, {{ item.xq }})</small>
        </button>
      </div>
    </div>

    <!-- 模式 B -->
    <div v-else>
      <div class="ctrl">
        <div class="seg">
          <button :class="{ on: invSubMode === 'two' }" @click="invSubMode = 'two'">双因子基向量法（1<sub>p</sub> 与 1<sub>q</sub>）</button>
          <button :class="{ on: invSubMode === 'sunzi' }" @click="invSubMode = 'sunzi'">三因子《孙子算经》（mod 3, 5, 7）</button>
        </div>
      </div>

      <div v-if="invSubMode === 'two'">
        <p class="widget-note">
          求 f⁻¹(x<sub>p</sub>, x<sub>q</sub>)：先用扩展欧几里得求 Xp + Yq = 1，得单位基 1<sub>p</sub> = [Yq mod N] ↔ (1, 0) 与 1<sub>q</sub> = [Xp mod N] ↔ (0, 1)，再线性组合 x = [x<sub>p</sub>·1<sub>p</sub> + x<sub>q</sub>·1<sub>q</sub> mod N]。
        </p>
        <div class="ctrl">
          <button v-for="pr in TWO_PRESETS" :key="pr.label" class="btn" @click="loadTwoPreset(pr)">{{ pr.label }}</button>
        </div>
        <div class="ctrl">
          <label>p = <b>{{ invP }}</b>, q = <b>{{ invQ }}</b> (N = {{ invP * invQ }})</label>
          <label>x<sub>p</sub> (mod {{ invP }}) =
            <input v-model.number="invXp" type="range" min="0" :max="invP - 1">
            <b>{{ mod(invXp, invP) }}</b>
          </label>
          <label>x<sub>q</sub> (mod {{ invQ }}) =
            <input v-model.number="invXq" type="range" min="0" :max="invQ - 1">
            <b>{{ mod(invXq, invQ) }}</b>
          </label>
        </div>

        <div v-if="twoRes" class="stats">
          <div class="stat">
            <b>{{ twoRes.X }}·{{ invP }} + ({{ twoRes.Y }})·{{ invQ }} = 1</b>
            <span>步骤 1：扩展欧几里得求贝祖等式</span>
          </div>
          <div class="stat">
            <b>1<sub>p</sub> = {{ twoRes.oneP }}, &nbsp;1<sub>q</sub> = {{ twoRes.oneQ }}</b>
            <span>步骤 2：单位基 ↔ (1, 0) 与 (0, 1)</span>
          </div>
          <div class="stat">
            <b class="ok-c">x = {{ twoRes.x }}</b>
            <span>校验：{{ twoRes.x }} mod {{ invP }} = {{ mod(twoRes.x, invP) }}，{{ twoRes.x }} mod {{ invQ }} = {{ mod(twoRes.x, invQ) }}</span>
          </div>
        </div>
        <div v-if="twoRes" class="out">
          <span class="lbl">步骤 3 · 线性组合还原</span>
          <div>
            f⁻¹({{ mod(invXp, invP) }}, {{ mod(invXq, invQ) }})
            = [ {{ mod(invXp, invP) }} × {{ twoRes.oneP }} + {{ mod(invXq, invQ) }} × {{ twoRes.oneQ }} mod {{ twoRes.N }} ]
            = [ {{ mod(invXp, invP) * twoRes.oneP + mod(invXq, invQ) * twoRes.oneQ }} mod {{ twoRes.N }} ]
            = <b>{{ twoRes.x }}</b>
          </div>
        </div>
      </div>

      <div v-else>
        <p class="widget-note">
          《孙子算经》“物不知数”：模数 (3, 5, 7) 两两互素，N = 105。固定单位基为 1₃ = 70 ↔ (1,0,0)、1₅ = 21 ↔ (0,1,0)、1₇ = 15 ↔ (0,0,1)。拖动余数验证古法！
        </p>
        <div class="ctrl">
          <label>三三数之剩 <b>{{ szR1 }}</b> <input v-model.number="szR1" type="range" min="0" max="2"></label>
          <label>五五数之剩 <b>{{ szR2 }}</b> <input v-model.number="szR2" type="range" min="0" max="4"></label>
          <label>七七数之剩 <b>{{ szR3 }}</b> <input v-model.number="szR3" type="range" min="0" max="6"></label>
          <button class="btn" @click="szR1 = 2; szR2 = 3; szR3 = 2">恢复原题 (2, 3, 2)</button>
        </div>
        <div v-if="sunziRes" class="out" style="margin-bottom:10px">
          <span class="lbl">古法直译为现代 CRT 线性组合</span>
          <div>
            x = [ {{ szR1 }}×70 + {{ szR2 }}×21 + {{ szR3 }}×15 mod 105 ]
            = [ {{ szR1 * 70 }} + {{ szR2 * 21 }} + {{ szR3 * 15 }} mod 105 ]
            = [ {{ sunziRes.rawSum }} mod 105 ] = <b>{{ sunziRes.x }}</b>
          </div>
        </div>
        <div v-if="sunziRes" class="stats">
          <div class="stat"><b class="ok-c">答曰：{{ sunziRes.x }}</b><span>唯一最小非负整数解（∈ Z₁₀₅）</span></div>
          <div class="stat"><b>{{ sunziRes.x }} ≡ {{ mod(sunziRes.x, 3) }} (mod 3)</b><span>三三数之剩 {{ szR1 }} ✓</span></div>
          <div class="stat"><b>{{ sunziRes.x }} ≡ {{ mod(sunziRes.x, 5) }} (mod 5)</b><span>五五数之剩 {{ szR2 }} ✓</span></div>
          <div class="stat"><b>{{ sunziRes.x }} ≡ {{ mod(sunziRes.x, 7) }} (mod 7)</b><span>七七数之剩 {{ szR3 }} ✓</span></div>
        </div>
      </div>
    </div>
  </Widget>
</template>

<style scoped>
.crt-grid { display: flex; flex-wrap: wrap; gap: 6px; }
.crt-card {
  display: inline-flex; flex-direction: column; align-items: center;
  min-width: 72px; padding: 5px 8px; border-radius: 8px; cursor: pointer;
  border: 1px solid var(--line); background: var(--vp-c-bg); color: var(--ink);
  font-family: var(--vp-font-family-mono); transition: all .15s;
}
.crt-card b { font-size: 14px; }
.crt-card small { font-size: 11px; color: var(--ink-3); }
.crt-card.res { background: var(--accent); border-color: var(--accent); color: var(--vp-c-bg); }
.crt-card.res small { color: var(--vp-c-bg); opacity: .88; }
.crt-card.pick { background: var(--prin-bg); border-color: var(--prin); }
</style>
