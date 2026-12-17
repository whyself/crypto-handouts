<script setup lang="ts">
import { ref, computed } from 'vue'
import { gcd, eulerPhi, primeFactorize, zStarElements, modInverse } from '../lib/l10a'

const PRESETS = [
  { label: 'N = 7（素数）', n: 7 },
  { label: 'N = 8（课件反例）', n: 8 },
  { label: 'N = 12（合数）', n: 12 },
  { label: 'N = 15（课件例题 5×3）', n: 15 },
  { label: 'N = 16（素数幂 2⁴）', n: 16 },
  { label: 'N = 24', n: 24 }
]

const N = ref(15)
const mode = ref<'zstar' | 'zn_mul_nz' | 'zn_add'>('zstar')

const safeN = computed(() => Math.min(36, Math.max(2, Math.trunc(Number(N.value) || 15))))
const factors = computed(() => primeFactorize(safeN.value))
const phi = computed(() => eulerPhi(safeN.value))
const zStar = computed(() => zStarElements(safeN.value))
const allElements = computed(() => Array.from({ length: safeN.value }, (_, i) => i))

const factorExpr = computed(() =>
  factors.value.map(f => (f.e === 1 ? `${f.p}` : `${f.p}^${f.e}`)).join(' · ')
)
const phiFormula = computed(() =>
  factors.value
    .map(f => (f.e === 1 ? `(${f.p} − 1)` : `${f.p}^${f.e - 1}·(${f.p} − 1)`))
    .join(' · ')
)

// 用于展示凯莱表的元素集合（太大时截断提示，避免表格过宽）
const tableElems = computed(() => {
  if (mode.value === 'zstar') return zStar.value
  if (mode.value === 'zn_mul_nz') return Array.from({ length: safeN.value - 1 }, (_, i) => i + 1)
  return allElements.value
})
const tooLarge = computed(() => tableElems.value.length > 16)

function cellOp(a: number, b: number): number {
  if (mode.value === 'zn_add') return (a + b) % safeN.value
  return (a * b) % safeN.value
}

// 检查群公理是否成立
const axiomCheck = computed(() => {
  const n = safeN.value
  if (mode.value === 'zn_add') {
    return {
      isGroup: true,
      name: `(ℤ${n}, + mod ${n})`,
      closure: { ok: true, msg: '任意两数之和 mod N 仍在 {0, …, N−1}' },
      identity: { ok: true, msg: '加法单位元 e = 0' },
      inverse: { ok: true, msg: '每个 a 的加法逆元为 (N − a) mod N' },
      assoc: { ok: true, msg: '继承整数加法结合律与交换律（阿贝尔群）' }
    }
  }
  if (mode.value === 'zstar') {
    return {
      isGroup: true,
      name: `(ℤ*${n}, × mod ${n})`,
      closure: { ok: true, msg: 'gcd(a,N)=1 且 gcd(b,N)=1 ⇒ gcd(ab mod N, N)=1' },
      identity: { ok: true, msg: '乘法单位元 e = 1 ∈ ℤ*N' },
      inverse: { ok: true, msg: '由命题 8.7，每个元素与 N 互素，模逆唯一存在且仍在 ℤ*N 内' },
      assoc: { ok: true, msg: '继承整数乘法结合律与交换律（阶为 φ(N) 的阿贝尔群）' }
    }
  }
  // mode === 'zn_mul_nz': {1, ..., N-1} 关于模乘法
  const isPrime = factors.value.length === 1 && factors.value[0].e === 1
  if (isPrime) {
    return {
      isGroup: true,
      name: `({1, …, ${n - 1}}, × mod ${n})`,
      closure: { ok: true, msg: `因为 ${n} 是素数，{1,…,N−1} 恰好等于 ℤ*${n}，乘积永不为 0` },
      identity: { ok: true, msg: '乘法单位元 e = 1' },
      inverse: { ok: true, msg: `每个 1 ≤ b < ${n} 均与素数 ${n} 互素，逆元存在` },
      assoc: { ok: true, msg: '构成阶为 N−1 的阿贝尔群！' }
    }
  }
  // 找一个封闭性反例 (a*b ≡ 0) 和不可逆元素
  let zeroPair: [number, number] | null = null
  for (let i = 1; i < n && !zeroPair; i++) {
    for (let j = i; j < n; j++) {
      if ((i * j) % n === 0) {
        zeroPair = [i, j]
        break
      }
    }
  }
  const nonInv = Array.from({ length: n - 1 }, (_, i) => i + 1).filter(x => gcd(x, n) !== 1)
  return {
    isGroup: false,
    name: `({1, …, ${n - 1}}, × mod ${n})`,
    closure: {
      ok: false,
      msg: zeroPair
        ? `封闭性失败！${zeroPair[0]} × ${zeroPair[1]} ≡ 0 (mod ${n})，0 不在集合内！`
        : '封闭性失败'
    },
    identity: { ok: true, msg: '乘法单位元 e = 1 存在' },
    inverse: {
      ok: false,
      msg: `逆元不存在！元素 {${nonInv.slice(0, 6).join(', ')}${nonInv.length > 6 ? ', …' : ''}} 与 ${n} 不互素，没有模逆元`
    },
    assoc: { ok: true, msg: '结合律仍成立，但因封闭性与逆元均不满足，不是群！' }
  }
})
</script>

<template>
  <Widget title="群 ℤₙ、乘法群 ℤₙ* 与欧拉函数 φ(N) 实验室">
    <p class="widget-note">
      对比完全剩余系 ℤ<sub>N</sub>（模加法群）、去掉 0 的 {1,…,N−1}（仅当 N 为素数才是模乘法群），以及简化剩余系 ℤ<sub>N</sub>*（对任意 N &gt; 1 均构成阶为 φ(N) 的模乘法群）。
    </p>

    <div class="ctrl">
      <div class="seg">
        <button v-for="p in PRESETS" :key="p.n" :class="{ on: safeN === p.n }" @click="N = p.n">{{ p.label }}</button>
      </div>
    </div>

    <div class="ctrl">
      <label>模数 N = <b>{{ safeN }}</b>
        <input v-model.number="N" type="range" min="2" max="36">
      </label>
      <div class="seg">
        <button :class="{ on: mode === 'zstar' }" @click="mode = 'zstar'">乘法群 (ℤₙ*, ×)</button>
        <button :class="{ on: mode === 'zn_mul_nz' }" @click="mode = 'zn_mul_nz'">检验 ({1,…,N−1}, ×)</button>
        <button :class="{ on: mode === 'zn_add' }" @click="mode = 'zn_add'">加法群 (ℤₙ, +)</button>
      </div>
    </div>

    <!-- 元素网格：区分互素与非互素 -->
    <div class="elem-row">
      <span
        v-for="x in allElements"
        :key="x"
        class="cell"
        :class="{
          on: x > 0 && gcd(x, safeN) === 1,
          mark: x === 0
        }"
        :title="x === 0 ? '0：加法单位元，模乘不可逆' : (gcd(x, safeN) === 1 ? `${x} ∈ ℤ*${safeN}，逆元 = ${modInverse(x, safeN)}` : `gcd(${x}, ${safeN}) = ${gcd(x, safeN)} > 1，不可逆`)"
      >
        {{ x }}
        <small>{{ x === 0 ? '0' : (gcd(x, safeN) === 1 ? `⁻¹=${modInverse(x, safeN)}` : `d=${gcd(x, safeN)}`) }}</small>
      </span>
    </div>
    <p class="widget-note" style="margin-top:4px">
      高亮橙色方块为与 N 互素的元素（即 <b>ℤ<sub>{{ safeN }}</sub>*</b>，下方小字为其乘法逆元）；其余白色方块为与 N 有公因子 d &gt; 1 的不可逆元素。
    </p>

    <div class="stats">
      <div class="stat">
        <b>{{ factorExpr }}</b>
        <span>N = {{ safeN }} 的质因数分解</span>
      </div>
      <div class="stat">
        <b class="ok-c">φ({{ safeN }}) = {{ phi }}</b>
        <span>定理 8.19：{{ phiFormula }} = {{ phi }}</span>
      </div>
      <div class="stat">
        <b :class="axiomCheck.isGroup ? 'ok-c' : 'bad-c'">{{ axiomCheck.isGroup ? '是阿贝尔群 ✓' : '不是群 ✗' }}</b>
        <span>{{ axiomCheck.name }}</span>
      </div>
    </div>

    <!-- 群四公理验证卡片 -->
    <div class="out prose" style="margin-bottom:10px">
      <span class="lbl">{{ axiomCheck.name }} 的四条群公理逐项检验：</span>
      <div class="ax-grid">
        <div><b :class="axiomCheck.closure.ok ? 'ok-c' : 'bad-c'">{{ axiomCheck.closure.ok ? '✓' : '✗' }} 封闭性：</b>{{ axiomCheck.closure.msg }}</div>
        <div><b :class="axiomCheck.identity.ok ? 'ok-c' : 'bad-c'">{{ axiomCheck.identity.ok ? '✓' : '✗' }} 单位元：</b>{{ axiomCheck.identity.msg }}</div>
        <div><b :class="axiomCheck.inverse.ok ? 'ok-c' : 'bad-c'">{{ axiomCheck.inverse.ok ? '✓' : '✗' }} 逆元存在：</b>{{ axiomCheck.inverse.msg }}</div>
        <div><b :class="axiomCheck.assoc.ok ? 'ok-c' : 'bad-c'">{{ axiomCheck.assoc.ok ? '✓' : '✗' }} 结合/交换：</b>{{ axiomCheck.assoc.msg }}</div>
      </div>
    </div>

    <!-- 凯莱运算表 -->
    <div v-if="!tooLarge" class="table-wrap">
      <table class="mini-table cayley">
        <thead>
          <tr>
            <th>{{ mode === 'zn_add' ? '+' : '×' }}</th>
            <th v-for="col in tableElems" :key="'h-' + col">{{ col }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in tableElems" :key="'r-' + row">
            <th>{{ row }}</th>
            <td
              v-for="col in tableElems"
              :key="row + '-' + col"
              :class="{
                'id-cell': (mode === 'zn_add' && cellOp(row, col) === 0) || (mode !== 'zn_add' && cellOp(row, col) === 1),
                'zero-bad': mode === 'zn_mul_nz' && cellOp(row, col) === 0
              }"
            >
              {{ cellOp(row, col) }}
            </td>
          </tr>
        </tbody>
      </table>
      <p class="widget-note" style="margin:6px 0 0">
        提示：在合法的群凯莱表中，每行每列都是集合元素的完美排列（拉丁方性质），且每行恰出现一次单位元（绿底高亮）；当检验合数 N 的 ({1,…,N−1}, ×) 时，红底 <b>0</b> 直观暴露了封闭性与逆元的失效！
      </p>
    </div>
    <p v-else class="widget-note" style="margin:0">
      当前集合含 {{ tableElems.length }} 个元素（&gt; 16），凯莱表已自动折叠；调小 N（如 N ≤ 16，或查看 N = 24 的 ℤ*<sub>24</sub> 仅 8 个元素）即可展开完整凯莱表。
    </p>
  </Widget>
</template>

<style scoped>
.elem-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin: 10px 0 4px;
}
.elem-row .cell {
  width: 44px;
  height: 38px;
  font-size: 13.5px;
}
.ax-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px 14px;
  font-size: 13px;
  margin-top: 4px;
}
@media (max-width: 640px) {
  .ax-grid { grid-template-columns: 1fr; }
}
.table-wrap { overflow-x: auto; }
.cayley th, .cayley td {
  text-align: center;
  padding: 4px 6px;
  font-family: var(--vp-font-family-mono);
  font-size: 12.5px;
  min-width: 28px;
}
.cayley td.id-cell {
  background: var(--ex-bg);
  color: var(--ex);
  font-weight: 700;
}
.cayley td.zero-bad {
  background: var(--warn-bg);
  color: var(--warn);
  font-weight: 700;
}
</style>
