<script setup lang="ts">
import { ref, computed } from 'vue'
import { extendedGcdTrace, mod } from '../lib/l10a'

const PRESETS = [
  { label: '课件例 1：(385, 245)', a: 385, b: 245 },
  { label: '课件例 2：(385, 246)', a: 385, b: 246 },
  { label: '模逆例题：(11, 17)', a: 11, b: 17 },
  { label: '模逆高频：(7, 120)', a: 7, b: 120 },
  { label: '模逆高频：(11, 21)', a: 11, b: 21 },
  { label: 'Fibonacci 最坏：(89, 55)', a: 89, b: 55 }
]

const inputA = ref(385)
const inputB = ref(245)
const visibleRounds = ref(99) // 默认显示全部，支持步进
const showBacktrace = ref(true)
const kShift = ref(0)

const safeA = computed(() => Math.min(999999, Math.max(1, Math.trunc(Number(inputA.value) || 1))))
const safeB = computed(() => Math.min(999999, Math.max(1, Math.trunc(Number(inputB.value) || 1))))

const trace = computed(() => extendedGcdTrace(safeA.value, safeB.value))
const totalRounds = computed(() => trace.value.steps.length)
const shownSteps = computed(() => trace.value.steps.slice(0, Math.min(visibleRounds.value, totalRounds.value)))
const isFinished = computed(() => visibleRounds.value >= totalRounds.value)

// 通解 (X + k*(b/d), Y - k*(a/d))
const shiftedX = computed(() => trace.value.x + kShift.value * (safeB.value / trace.value.gcd))
const shiftedY = computed(() => trace.value.y - kShift.value * (safeA.value / trace.value.gcd))

const invAModB = computed(() => (trace.value.gcd === 1 && safeB.value > 1 ? mod(trace.value.x, safeB.value) : null))

function applyPreset(a: number, b: number) {
  inputA.value = a
  inputB.value = b
  visibleRounds.value = 99
  kShift.value = 0
}

function resetStep() {
  visibleRounds.value = 1
}

function nextStep() {
  if (visibleRounds.value < totalRounds.value) {
    visibleRounds.value++
  }
}

function showAll() {
  visibleRounds.value = 99
}
</script>

<template>
  <Widget title="欧几里得与扩展欧几里得算法步进演示台">
    <p class="widget-note">
      输入任意正整数 a, b，观察正向辗转相除如何求得 gcd(a, b)，以及反向回代如何构造裴蜀等式 Xa + Yb = gcd(a, b) 与乘法逆元。
    </p>

    <div class="ctrl">
      <div class="seg">
        <button
          v-for="p in PRESETS"
          :key="p.label"
          :class="{ on: safeA === p.a && safeB === p.b }"
          @click="applyPreset(p.a, p.b)"
        >
          {{ p.label }}
        </button>
      </div>
    </div>

    <div class="ctrl">
      <label>a =
        <input v-model.number="inputA" type="number" min="1" max="999999" class="num-in" @input="kShift = 0; visibleRounds = 99">
      </label>
      <label>b =
        <input v-model.number="inputB" type="number" min="1" max="999999" class="num-in" @input="kShift = 0; visibleRounds = 99">
      </label>
      <button class="btn" @click="resetStep">从第 1 轮步进</button>
      <button class="btn primary" :disabled="isFinished" @click="nextStep">下一轮 ({{ Math.min(visibleRounds, totalRounds) }}/{{ totalRounds }})</button>
      <button class="btn" @click="showAll">全部展开</button>
    </div>

    <div class="table-wrap">
      <table class="mini-table">
        <thead>
          <tr>
            <th>轮次</th>
            <th>a</th>
            <th>b</th>
            <th>商 q = ⌊a/b⌋</th>
            <th>余数 r = a mod b</th>
            <th>带余表示（供回代）</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(st, idx) in shownSteps"
            :key="st.round"
            :class="{ best: idx === totalRounds - 1 && isFinished }"
          >
            <td>{{ st.round }}</td>
            <td class="mono">{{ st.a }}</td>
            <td class="mono">{{ st.b }}</td>
            <td class="mono">{{ st.q }}</td>
            <td class="mono" :class="st.r === 0 ? 'bad-c' : 'ok-c'">{{ st.r }}</td>
            <td class="mono">{{ st.r }} = {{ st.a }} − {{ st.q }} × {{ st.b }}</td>
          </tr>
          <tr v-if="isFinished" class="stop-row">
            <td>终止</td>
            <td class="mono ok-c"><b>{{ trace.gcd }}</b></td>
            <td class="mono bad-c"><b>0</b></td>
            <td colspan="3">此时 b = 0，返回 a = <b>{{ trace.gcd }}</b>（共 {{ totalRounds }} 轮带余除法）</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="isFinished" class="stats">
      <div class="stat">
        <b class="ok-c">{{ trace.gcd }}</b>
        <span>最大公约数 gcd({{ safeA }}, {{ safeB }}){{ trace.gcd === 1 ? '（互素）' : '' }}</span>
      </div>
      <div class="stat">
        <b>({{ shiftedX }}, {{ shiftedY }})</b>
        <span>裴蜀系数 (X, Y)（k = {{ kShift }}）</span>
      </div>
      <div class="stat">
        <b :class="invAModB !== null ? 'ok-c' : 'bad-c'">
          {{ invAModB !== null ? invAModB : '不存在' }}
        </b>
        <span>{{ invAModB !== null ? `${safeA}⁻¹ mod ${safeB}（因互素）` : `gcd = ${trace.gcd} ≠ 1，无模逆` }}</span>
      </div>
    </div>

    <div v-if="isFinished" class="ctrl">
      <button class="btn" @click="showBacktrace = !showBacktrace">
        {{ showBacktrace ? '收起反向回代推导' : '展开反向回代推导' }}
      </button>
      <label>通解平移 k = <b>{{ kShift }}</b>
        <input v-model.number="kShift" type="range" min="-3" max="3">
      </label>
    </div>

    <div v-if="isFinished && showBacktrace" class="out prose">
      <span class="lbl">扩展欧几里得反向回代过程（由底向上消去余数）：</span>
      <div
        v-for="(line, i) in trace.backtrace"
        :key="i"
        class="bt-line"
        :class="{ hi: line.highlight }"
      >
        {{ line.text }}
      </div>
      <div class="verify-line">
        通解验算：({{ shiftedX }}) × {{ safeA }} + ({{ shiftedY }}) × {{ safeB }} =
        <b>{{ shiftedX * safeA + shiftedY * safeB }}</b>
        <span class="muted">（说明裴蜀表示不唯一，可按 X' = X + k·(b/d), Y' = Y − k·(a/d) 任意平移）</span>
      </div>
    </div>
  </Widget>
</template>

<style scoped>
.num-in {
  width: 96px;
  font: 14px var(--vp-font-family-mono);
  color: var(--ink);
  background: var(--vp-c-bg);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 5px 8px;
}
.table-wrap { overflow-x: auto; margin: 10px 0; }
.mono { font-family: var(--vp-font-family-mono); }
.stop-row td { background: var(--bg2); }
.bt-line {
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
  padding: 3px 6px;
  border-radius: 6px;
  margin-top: 4px;
}
.bt-line.hi {
  background: var(--ex-bg);
  color: var(--ex);
  font-weight: 700;
}
.verify-line {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--line);
  font-size: 13.5px;
}
</style>
