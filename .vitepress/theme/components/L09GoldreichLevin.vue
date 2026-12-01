<script setup lang="ts">
import { ref, computed } from 'vue'
import { randBits, bitsToStr, dotMod2, toyOwp8, type Bit } from '../lib/l09'

// 确定性初始值（SSR 安全）
const x = ref<Bit[]>([1, 0, 1, 1, 0, 1, 0, 0])
const r = ref<Bit[]>([0, 1, 1, 0, 1, 1, 0, 1])

const fx = computed(() => toyOwp8(x.value))
const prods = computed(() => x.value.map((xi, i) => ((xi & r.value[i]) as Bit)))
const hc = computed(() => dotMod2(x.value, r.value))

const activeTerms = computed(() => {
  const parts: string[] = []
  r.value.forEach((ri, i) => {
    if (ri === 1) parts.push(`x${i + 1}(=${x.value[i]})`)
  })
  return parts.length ? parts.join(' ⊕ ') : '0（r 全为 0，空子集）'
})

function flipX(i: number) {
  x.value[i] = (x.value[i] ^ 1) as Bit
  resetRecover()
}
function flipR(i: number) {
  r.value[i] = (r.value[i] ^ 1) as Bit
}
function randomXR() {
  x.value = randBits(8)
  r.value = randBits(8)
  resetRecover()
}
function randomR() {
  r.value = randBits(8)
}

// ===== 理想 GL 预言机反推演示 =====
const recStep = ref(0) // 已还原的位数 0..8
const recovered = ref<(Bit | null)[]>(Array(8).fill(null))

function resetRecover() {
  recStep.value = 0
  recovered.value = Array(8).fill(null)
}

function stepRecover() {
  if (recStep.value >= 8) return
  const k = recStep.value
  const ek: Bit[] = Array.from({ length: 8 }, (_, i) => (i === k ? 1 : 0) as Bit)
  r.value = ek
  recovered.value[k] = dotMod2(x.value, ek)
  recStep.value++
}

function recoverAll() {
  for (let k = 0; k < 8; k++) recovered.value[k] = x.value[k]
  recStep.value = 8
  r.value = [0, 0, 0, 0, 0, 0, 0, 1]
}

const recComplete = computed(() => recStep.value === 8)
const recFx = computed(() => (recComplete.value ? toyOwp8(recovered.value as Bit[]) : null))
</script>

<template>
  <Widget title="Goldreich–Levin 硬核谓词：随机子集异或与反推直觉">
    <p class="widget-note">
      给定任意 OWF（或 OWP）f，构造 g(x, r) = (f(x), r) 与硬核谓词 hc(x, r) = ⊕<sub>i=1..n</sub> (xᵢ · rᵢ)。点击任意格子可翻转比特：
    </p>

    <div class="ctrl">
      <button class="btn" @click="randomR">随机换一个掩码 r</button>
      <button class="btn" @click="randomXR">随机重置 (x, r)</button>
    </div>

    <div class="gl-rows">
      <div class="gl-row">
        <span class="gl-lbl">秘密输入 x</span>
        <div class="gl-cells">
          <button v-for="(b, i) in x" :key="'x' + i" class="cell btn-cell" :class="{ mark: r[i] === 1 }" @click="flipX(i)">
            <b>{{ b }}</b><small>x{{ i + 1 }}</small>
          </button>
        </div>
      </div>

      <div class="gl-row">
        <span class="gl-lbl">公开随机串 r</span>
        <div class="gl-cells">
          <button v-for="(b, i) in r" :key="'r' + i" class="cell btn-cell" :class="{ on: b === 1 }" @click="flipR(i)">
            <b>{{ b }}</b><small>r{{ i + 1 }}</small>
          </button>
        </div>
      </div>

      <div class="gl-row">
        <span class="gl-lbl">逐位相乘 xᵢ·rᵢ</span>
        <div class="gl-cells">
          <div v-for="(p, i) in prods" :key="'p' + i" class="cell" :class="{ mark: p === 1 }">
            <b>{{ p }}</b><small>{{ r[i] ? '选中' : '忽略' }}</small>
          </div>
        </div>
      </div>
    </div>

    <div class="out" style="margin:10px 0">
      <span class="lbl">公开输出 g(x, r) = (f(x), r) 与 1 比特硬核谓词 hc(x, r)</span>
      <div>g(x, r) = ( <b>{{ bitsToStr(fx) }}</b>, <b>{{ bitsToStr(r) }}</b> )</div>
      <div style="margin-top:4px">
        hc(x, r) = {{ activeTerms }} = <b class="hc-badge">{{ hc }}</b>
      </div>
    </div>

    <hr style="border:0;border-top:1px dashed var(--line);margin:14px 0">

    <p class="widget-note">
      <b>为什么一旦有人能预测 hc(x, r)，就能求逆 f(x)？（理想情形直觉）</b>
      假设敌手 A 拿到 (f(x), r) 总能以概率 1 猜中 hc(x, r)。规约只需依次输入标准基向量 r = e₁, e₂, …, e₈（仅第 k 位为 1），因为 hc(x, eₖ) = xₖ，8 次查询即可逐位套出完整原像 x！
    </p>

    <div class="ctrl">
      <button class="btn primary" :disabled="recComplete" @click="stepRecover">
        {{ recComplete ? '已全部套出' : `查询 A(f(x), e${recStep + 1}) 套出 x${recStep + 1}` }}
      </button>
      <button class="btn" :disabled="recComplete" @click="recoverAll">一键套出全部 8 位</button>
      <button class="btn" :disabled="recStep === 0" @click="resetRecover">重置</button>
    </div>

    <div class="gl-row" style="margin:8px 0">
      <span class="gl-lbl">已套出的 x′</span>
      <div class="gl-cells">
        <div v-for="(v, i) in recovered" :key="'rec' + i" class="cell" :class="{ on: v !== null }">
          <b>{{ v === null ? '?' : v }}</b><small>x′{{ i + 1 }}</small>
        </div>
      </div>
    </div>

    <div v-if="recComplete" class="out prose">
      <b class="ok-c">反推成功！</b>仅用 n = 8 次调用就恢复了 x′ = <code>{{ bitsToStr(recovered as Bit[]) }}</code>，验证 f(x′) = <code>{{ bitsToStr(recFx!) }}</code> = f(x)，攻破了 f 的单向性！
      <br><span class="muted">（注：当 A 的成功率仅为 1/2 + ε 时，不能直接喂固定向量 eₖ，因为 A 可能在稀疏的 eₖ 上故意猜错；完整 Goldreich–Levin 证明用随机 r 与 r ⊕ eₖ 做差，结合随机子空间猜测与列表译码，仍可在多项式时间内恢复 x。）</span>
    </div>
  </Widget>
</template>

<style scoped>
.gl-rows { display: flex; flex-direction: column; gap: 8px; margin: 10px 0; }
.gl-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.gl-lbl { width: 104px; font-size: 13px; color: var(--ink-2); font-weight: 600; flex-shrink: 0; }
.gl-cells { display: flex; gap: 6px; flex-wrap: wrap; }
.btn-cell { cursor: pointer; }
.btn-cell:hover { border-color: var(--accent); }
.hc-badge {
  display: inline-block; padding: 0 8px; border-radius: 6px;
  background: var(--accent); color: var(--vp-c-bg);
}
.btn:disabled { opacity: .45; cursor: not-allowed; }
</style>
