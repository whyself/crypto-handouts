<script setup lang="ts">
import { ref, computed } from 'vue'
import { gcd, eulerPhi, zStarElements, modPowBig, isPrimeExact, primeFactorize, elementOrder } from '../lib/l10a'

const tab = ref<'orbit' | 'fermat'>('orbit')

// ===== 模式 A：费马-欧拉定理与元素阶轨道 =====
const orbitN = ref(15)
const orbitA = ref(2)

const safeOrbitN = computed(() => Math.min(35, Math.max(3, Math.trunc(Number(orbitN.value) || 15))))
const orbitZStar = computed(() => zStarElements(safeOrbitN.value))
const activeA = computed(() => {
  if (orbitZStar.value.includes(orbitA.value)) return orbitA.value
  return orbitZStar.value[0] ?? 1
})
const orbitPhi = computed(() => eulerPhi(safeOrbitN.value))
const ordA = computed(() => elementOrder(activeA.value, safeOrbitN.value) ?? 1)

const orbitSeq = computed(() => {
  const n = safeOrbitN.value
  const a = activeA.value
  const m = orbitPhi.value
  const list: { exp: number; val: number; isOne: boolean }[] = []
  let cur = 1
  for (let k = 1; k <= m; k++) {
    cur = (cur * a) % n
    list.push({ exp: k, val: cur, isOne: cur === 1 })
  }
  return list
})

// ===== 模式 B：费马非素性检验与伪素数陷阱 =====
const FERMAT_PRESETS = [
  { label: '课件：221 = 13×17（合数）', n: 221, a: 2 },
  { label: '课件：223（真素数）', n: 223, a: 2 },
  { label: '陷阱：341 = 11×31（2-伪素数）', n: 341, a: 2 },
  { label: '终极陷阱：561 = 3×11×17（Carmichael 数）', n: 561, a: 2 },
  { label: '小合数：15 = 3×5', n: 15, a: 2 }
]

const testN = ref(221)
const testA = ref(2)

const safeTestN = computed(() => Math.min(5000, Math.max(3, Math.trunc(Number(testN.value) || 221))))
const safeTestA = computed(() => {
  const v = Math.trunc(Number(testA.value) || 2)
  return Math.min(safeTestN.value - 1, Math.max(1, v))
})

const testIsPrime = computed(() => isPrimeExact(safeTestN.value))
const testFactors = computed(() => primeFactorize(safeTestN.value))
const testGcd = computed(() => gcd(safeTestA.value, safeTestN.value))
const fermatVal = computed(() =>
  Number(modPowBig(BigInt(safeTestA.value), BigInt(safeTestN.value - 1), BigInt(safeTestN.value)))
)

// 扫描所有基 2..N-1：统计多少个“费马骗子”（a^{N-1} ≡ 1）与多少个“合数证人”
const baseScan = computed(() => {
  const n = safeTestN.value
  let liars = 0
  let coprimeTotal = 0
  let witnesses = 0
  const sampleWitnesses: number[] = []
  const sampleLiars: number[] = []
  for (let a = 2; a < n; a++) {
    const g = gcd(a, n)
    if (g === 1) coprimeTotal++
    const r = Number(modPowBig(BigInt(a), BigInt(n - 1), BigInt(n)))
    if (r === 1) {
      liars++
      if (sampleLiars.length < 6) sampleLiars.push(a)
    } else {
      witnesses++
      if (sampleWitnesses.length < 6) sampleWitnesses.push(a)
    }
  }
  const isCarmichael = !testIsPrime.value && coprimeTotal > 0 && liars === coprimeTotal
  return { liars, witnesses, coprimeTotal, sampleWitnesses, sampleLiars, isCarmichael }
})

function applyFermatPreset(p: typeof FERMAT_PRESETS[number]) {
  testN.value = p.n
  testA.value = p.a
}
</script>

<template>
  <Widget title="费马-欧拉定理幂轨迹与非素性检验实验台">
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: tab === 'orbit' }" @click="tab = 'orbit'">实验 1：群幂循环与 a^φ(N) ≡ 1</button>
        <button :class="{ on: tab === 'fermat' }" @click="tab = 'fermat'">实验 2：费马非素性检验与伪素数陷阱</button>
      </div>
    </div>

    <!-- Tab 1: Orbit -->
    <div v-if="tab === 'orbit'">
      <p class="widget-note">
        任取 N &gt; 1 与 a ∈ ℤ<sub>N</sub>*，依次计算 a¹, a², …, a<sup>φ(N)</sup> mod N：你会发现不仅最终必然精确回到 <b>1</b>（推论 8.21 费马-欧拉定理），而且首次回到 1 的最小正指数（元素的阶 ord(a)）永远整除 φ(N)！
      </p>
      <div class="ctrl">
        <label>模数 N = <b>{{ safeOrbitN }}</b>（φ(N) = {{ orbitPhi }}）
          <input v-model.number="orbitN" type="range" min="3" max="35">
        </label>
      </div>
      <div class="ctrl">
        <span class="muted" style="font-size:13px">选择底数 a ∈ ℤ<sub>{{ safeOrbitN }}</sub>*：</span>
        <div class="a-pills">
          <button
            v-for="x in orbitZStar"
            :key="x"
            class="btn"
            :class="{ primary: activeA === x }"
            @click="orbitA = x"
          >{{ x }}</button>
        </div>
      </div>

      <div class="orbit-grid">
        <div
          v-for="item in orbitSeq"
          :key="item.exp"
          class="orbit-box"
          :class="{ one: item.isOne, end: item.exp === orbitPhi }"
        >
          <small>{{ activeA }}<sup>{{ item.exp }}</sup></small>
          <b>{{ item.val }}</b>
        </div>
      </div>

      <div class="stats">
        <div class="stat">
          <b class="ok-c">{{ activeA }}<sup>{{ orbitPhi }}</sup> ≡ 1 (mod {{ safeOrbitN }})</b>
          <span>费马-欧拉定理验证（|ℤ*<sub>{{ safeOrbitN }}</sub>| = {{ orbitPhi }}）</span>
        </div>
        <div class="stat">
          <b>ord({{ activeA }}) = {{ ordA }}</b>
          <span>循环周期（{{ orbitPhi }} / {{ ordA }} = {{ orbitPhi / ordA }} 个完整周期）</span>
        </div>
      </div>
    </div>

    <!-- Tab 2: Fermat non-primality test -->
    <div v-else>
      <p class="widget-note">
        推论 8.21 指出：若 N 是素数，则对所有 1 ≤ a ≤ N−1 必有 a<sup>N−1</sup> ≡ 1 (mod N)。取其逆否命题：<b>只要找到一个 a 使 a<sup>N−1</sup> ≢ 1 (mod N)，就能 100% 断定 N 是合数</b>。但反过来，通过检验并不保证 N 是素数！
      </p>

      <div class="ctrl">
        <div class="seg">
          <button
            v-for="p in FERMAT_PRESETS"
            :key="p.label"
            :class="{ on: safeTestN === p.n && safeTestA === p.a }"
            @click="applyFermatPreset(p)"
          >
            {{ p.label }}
          </button>
        </div>
      </div>

      <div class="ctrl">
        <label>待测数 N =
          <input v-model.number="testN" type="number" min="3" max="5000" class="num-in">
        </label>
        <label>检验底数 a =
          <input v-model.number="testA" type="number" min="1" :max="safeTestN - 1" class="num-in">
        </label>
      </div>

      <div class="stats">
        <div class="stat">
          <b :class="fermatVal === 1 ? 'ok-c' : 'bad-c'">{{ fermatVal }}</b>
          <span>{{ safeTestA }}<sup>{{ safeTestN - 1 }}</sup> mod {{ safeTestN }}</span>
        </div>
        <div class="stat">
          <b :class="fermatVal === 1 ? 'ok-c' : 'bad-c'">
            {{ fermatVal !== 1 ? '确定是合数 ✓' : '通过本次检验（未必是素数！）' }}
          </b>
          <span>单次费马检验结论（gcd({{ safeTestA }},{{ safeTestN }})={{ testGcd }}）</span>
        </div>
        <div class="stat">
          <b :class="testIsPrime ? 'ok-c' : 'bad-c'">{{ testIsPrime ? '真素数' : '合数' }}</b>
          <span>真实分解：{{ testFactors.map(f => f.e === 1 ? `${f.p}` : `${f.p}^${f.e}`).join(' × ') }}</span>
        </div>
      </div>

      <div class="out prose">
        <span class="lbl">在所有非平凡底数 a ∈ {2, …, {{ safeTestN - 1 }}} 上的全景扫描：</span>
        <template v-if="testIsPrime">
          <div>
            全部 <b>{{ safeTestN - 2 }}</b> 个底数均满足 a<sup>{{ safeTestN - 1 }}</sup> ≡ 1 (mod {{ safeTestN }})，无任何合数证人（费马小定理成立）。
          </div>
        </template>
        <template v-else>
          <div>
            合数证人（使 a<sup>{{ safeTestN - 1 }}</sup> ≢ 1）：<b class="bad-c">{{ baseScan.witnesses }}</b> 个
            <span v-if="baseScan.sampleWitnesses.length">（如 a = {{ baseScan.sampleWitnesses.join(', ') }}）</span>；
            费马骗子（误通过检验）：<b>{{ baseScan.liars }}</b> 个
            <span v-if="baseScan.sampleLiars.length">（如 a = {{ baseScan.sampleLiars.join(', ') }}）</span>。
          </div>
          <div v-if="baseScan.isCarmichael" class="bad-c" style="margin-top:6px">
            <b>Carmichael 数警报！</b>对所有与 {{ safeTestN }} 互素的底数 a，费马等式 a<sup>{{ safeTestN - 1 }}</sup> ≡ 1 竟然全都成立！只有撞到 gcd(a, {{ safeTestN }}) &gt; 1 的因子（如 a = {{ baseScan.sampleWitnesses[0] }}）才会露馅。这就是为什么密码学中不能只靠费马检验，而需要更强的 Miller–Rabin 素性检验！
          </div>
          <div v-else-if="fermatVal === 1" class="bad-c" style="margin-top:6px">
            <b>伪素数陷阱！</b>{{ safeTestN }} 是合数，却成功骗过了底数 a = {{ safeTestA }}；试着把底数换成 a = {{ baseScan.sampleWitnesses[0] }} 就能立刻抓出它是合数！
          </div>
        </template>
      </div>
    </div>
  </Widget>
</template>

<style scoped>
.a-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.a-pills .btn {
  padding: 3px 9px;
  font-family: var(--vp-font-family-mono);
  font-size: 12.5px;
}
.orbit-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 10px 0;
}
.orbit-box {
  min-width: 52px;
  padding: 5px 8px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--vp-c-bg);
  text-align: center;
  font-family: var(--vp-font-family-mono);
  display: inline-flex;
  flex-direction: column;
}
.orbit-box small {
  font-size: 10.5px;
  color: var(--ink-3);
}
.orbit-box b {
  font-size: 14.5px;
  color: var(--ink);
}
.orbit-box.one {
  border-color: var(--ex);
  background: var(--ex-bg);
}
.orbit-box.one b {
  color: var(--ex);
}
.orbit-box.end {
  border-width: 2px;
  border-color: var(--accent);
}
.num-in {
  width: 88px;
  font: 14px var(--vp-font-family-mono);
  color: var(--ink);
  background: var(--vp-c-bg);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 5px 8px;
}
</style>
