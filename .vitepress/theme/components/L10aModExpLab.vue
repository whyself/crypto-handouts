<script setup lang="ts">
import { ref, computed } from 'vue'
import { modExpTrace, eulerPhi, gcd } from '../lib/l10a'

const PRESETS = [
  { label: '课件压轴：2¹⁹⁴⁹¹⁰⁰¹ mod 11', a: 2, e: '19491001', n: 11 },
  { label: '欧拉降幂：2²⁴⁰³ mod 21', a: 2, e: '2403', n: 21 },
  { label: '费马检验：2²²⁰ mod 221', a: 2, e: '220', n: 221 },
  { label: '费马检验：2²²² mod 223', a: 2, e: '222', n: 223 },
  { label: '大指数演示：3¹⁰⁰⁰⁰⁰ mod 97', a: 3, e: '100000', n: 97 }
]

const baseIn = ref(2)
const expStr = ref('19491001')
const modIn = ref(11)
const useEulerReduce = ref(false)

const safeN = computed(() => Math.min(1000000, Math.max(2, Math.trunc(Number(modIn.value) || 11))))
const safeA = computed(() => Math.max(0, Math.trunc(Number(baseIn.value) || 0)))
const safeExp = computed<bigint>(() => {
  const cleaned = String(expStr.value).replace(/[^0-9]/g, '')
  if (!cleaned) return 0n
  try {
    const v = BigInt(cleaned.slice(0, 15))
    return v
  } catch {
    return 0n
  }
})

const phiN = computed(() => eulerPhi(safeN.value))
const isCoprime = computed(() => gcd(safeA.value, safeN.value) === 1)

const effectiveExp = computed<bigint>(() => {
  if (useEulerReduce.value && isCoprime.value && phiN.value > 0) {
    return safeExp.value % BigInt(phiN.value)
  }
  return safeExp.value
})

const trace = computed(() => modExpTrace(BigInt(safeA.value), effectiveExp.value, BigInt(safeN.value)))

function applyPreset(p: typeof PRESETS[number]) {
  baseIn.value = p.a
  expStr.value = p.e
  modIn.value = p.n
  useEulerReduce.value = false
}
</script>

<template>
  <Widget title="模幂快速算法（平方-乘）与费马-欧拉指数约减演示">
    <p class="widget-note">
      若用朴素连乘算 a<sup>c</sup> mod N 需要 c 次乘法（关于比特长度 ||c|| 是<b>指数时间</b>）；而按 c 的二进制展开做<b>平方-乘（Square-and-Multiply）</b>只需最多 2·||c|| 次模乘（<b>多项式时间</b>）。若已知 φ(N) 且 gcd(a, N) = 1，还能先用费马-欧拉定理把指数约减到 c mod φ(N)！
    </p>

    <div class="ctrl">
      <div class="seg">
        <button
          v-for="p in PRESETS"
          :key="p.label"
          :class="{ on: safeA === p.a && expStr === p.e && safeN === p.n }"
          @click="applyPreset(p)"
        >
          {{ p.label }}
        </button>
      </div>
    </div>

    <div class="ctrl">
      <label>底数 a =
        <input v-model.number="baseIn" type="number" min="0" max="999999" class="num-in">
      </label>
      <label>指数 c =
        <input v-model="expStr" type="text" class="exp-in" placeholder="正整数">
      </label>
      <label>模数 N =
        <input v-model.number="modIn" type="number" min="2" max="1000000" class="num-in">
      </label>
      <button
        class="btn"
        :class="{ primary: useEulerReduce }"
        :disabled="!isCoprime"
        @click="useEulerReduce = !useEulerReduce"
      >
        {{ useEulerReduce ? '已开启：先约减 c mod φ(N)' : '开启费马-欧拉指数约减' }}
      </button>
    </div>

    <div class="stats">
      <div class="stat">
        <b class="ok-c">{{ trace.result.toString() }}</b>
        <span>计算结果 [{{ safeA }}<sup>{{ safeExp.toString() }}</sup> mod {{ safeN }}]</span>
      </div>
      <div class="stat">
        <b>{{ trace.mulCount }} 次模乘</b>
        <span>平方-乘开销（{{ trace.bits.length }} 比特）</span>
      </div>
      <div class="stat">
        <b class="bad-c">{{ safeExp > 0n ? (safeExp - 1n).toLocaleString() : '0' }} 次</b>
        <span>朴素连乘所需次数（指数级！）</span>
      </div>
      <div class="stat">
        <b>φ({{ safeN }}) = {{ phiN }}</b>
        <span>{{ isCoprime ? `gcd(a,N)=1，c mod φ(N) = ${(safeExp % BigInt(phiN)).toString()}` : '不互素，不能直接用 φ(N) 约减' }}</span>
      </div>
    </div>

    <div class="out prose" style="margin-bottom:10px">
      <span class="lbl">实际参与平方-乘的指数二进制展开（从高位 MSB 到低位 LSB）：</span>
      <span class="mono">
        {{ effectiveExp.toString() }} = ({{ trace.bits }})<sub>2</sub>
        <template v-if="useEulerReduce && isCoprime">
          <span class="ok-c"> ← 已由 {{ safeExp.toString() }} ≡ {{ effectiveExp.toString() }} (mod {{ phiN }}) 约减！</span>
        </template>
      </span>
    </div>

    <div class="table-wrap">
      <table class="mini-table">
        <thead>
          <tr>
            <th>步</th>
            <th>当前比特</th>
            <th>步前累积 acc</th>
            <th>平方：acc² mod {{ safeN }}</th>
            <th>若比特为 1 则再乘 {{ safeA % safeN }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(st, idx) in trace.steps"
            :key="st.index"
            :class="{ best: idx === trace.steps.length - 1 }"
          >
            <td>{{ st.index }}</td>
            <td class="mono"><span class="bit-pill" :class="{ one: st.bit === '1' }">{{ st.bit }}</span></td>
            <td class="mono">{{ st.before.toString() }}</td>
            <td class="mono">{{ st.afterSquare.toString() }}</td>
            <td class="mono">
              <template v-if="st.multiplied">
                {{ st.afterSquare.toString() }} × {{ safeA % safeN }} ≡ <b>{{ st.afterMul.toString() }}</b>
              </template>
              <template v-else>
                <span class="muted">跳过（保持 {{ st.afterMul.toString() }}）</span>
              </template>
            </td>
          </tr>
          <tr v-if="trace.steps.length === 0">
            <td colspan="5">指数为 0，定义 {{ safeA }}<sup>0</sup> mod {{ safeN }} = 1。</td>
          </tr>
        </tbody>
      </table>
    </div>
  </Widget>
</template>

<style scoped>
.num-in {
  width: 86px;
  font: 14px var(--vp-font-family-mono);
  color: var(--ink);
  background: var(--vp-c-bg);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 5px 8px;
}
.exp-in {
  width: 126px;
}
.table-wrap { overflow-x: auto; max-height: 290px; overflow-y: auto; border: 1px solid var(--line-2); border-radius: 8px; }
.mono { font-family: var(--vp-font-family-mono); }
.bit-pill {
  display: inline-block;
  width: 22px;
  text-align: center;
  border-radius: 5px;
  background: var(--bg2);
  color: var(--ink-2);
  font-weight: 700;
}
.bit-pill.one {
  background: var(--accent-soft);
  color: var(--accent);
}
</style>
