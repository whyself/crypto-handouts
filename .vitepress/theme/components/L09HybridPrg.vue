<script setup lang="ts">
import { ref, computed } from 'vue'

// 定理 7.20：把扩展因子 n+1 的 PRG G 迭代 p 步拉伸为 n+p 位，并用 Hybrid Argument 证明安全性
const p = ref(4)
const mode = ref<'chain' | 'reduce'>('chain')

// 混合链模式：当前查看 H_k（0..p）
const hIdx = ref(0)
// 规约模式：随机抽到的位置 i ∈ {1..p}，以及外部挑战 w 是 G(s) 还是 r
const redI = ref(2)
const redWorld = ref<'G' | 'r'>('G')

// 裂项相消条形图：每个 H_k 上区分器 D 输出 1 的概率 q_k
const qVals = ref<number[]>([0.82, 0.71, 0.56, 0.44, 0.30, 0.22, 0.18])

function setP(newP: number) {
  p.value = newP
  if (hIdx.value > newP) hIdx.value = newP
  if (redI.value > newP) redI.value = newP
}

// 当前高亮呈现的有效混合下标 k（规约模式下：w=G(s) 对应 H_{i-1}，w=r 对应 H_i）
const activeK = computed(() =>
  mode.value === 'chain' ? hIdx.value : (redWorld.value === 'G' ? redI.value - 1 : redI.value)
)

const activeDesc = computed(() => {
  const k = activeK.value
  const P = p.value
  if (mode.value === 'chain') {
    if (k === 0) {
      return `<b>H<sub>0</sub>（真实分布 Ĝ(s)）</b>：只均匀抽初始种子 s<sub>0</sub> ∈ {0,1}<sup>n</sup>，其余 σ<sub>1</sub>,…,σ<sub>${P}</sub> 与最终状态 s<sub>${P}</sub> <b>全部由 G 迭代生成</b>。`
    }
    if (k === P) {
      return `<b>H<sub>${P}</sub>（真随机分布 U<sub>n+${P}</sub>）</b>：不再调用 G，全部 ${P} 个输出比特 σ<sub>1</sub>,…,σ<sub>${P}</sub> 与最终状态 s<sub>${P}</sub> <b>全部独立均匀随机选取</b>。`
    }
    return `<b>混合分布 H<sub>${k}</sub></b>：前 ${k} 个输出比特 σ<sub>1</sub>,…,σ<sub>${k}</sub> 与当前状态 s<sub>${k}</sub> <b>独立均匀随机选取（绿）</b>；从 s<sub>${k}</sub> 出发，后 ${P - k} 步正常迭代调用 G 生成 σ<sub>${k + 1}</sub>,…,σ<sub>${P}</sub> 与 s<sub>${P}</sub>（橙）。`
  }
  const i = redI.value
  return redWorld.value === 'G'
    ? `<b>规约 D′ 收到 w = G(s)</b>：把 w 填入第 ${i} 步的 (σ<sub>${i}</sub>, s<sub>${i}</sub>)，前面 σ<sub>1</sub>,…,σ<sub>${i - 1}</sub> 随机选，后面 ${P - i} 步自己迭代 G —— 喂给 D 的分布<b>严格等于 H<sub>${i - 1}</sub></b>！`
    : `<b>规约 D′ 收到 w = r（真随机）</b>：把 w 填入第 ${i} 步的 (σ<sub>${i}</sub>, s<sub>${i}</sub>)，前面 σ<sub>1</sub>,…,σ<sub>${i - 1}</sub> 随机选，后面 ${P - i} 步自己迭代 G —— 喂给 D 的分布<b>严格等于 H<sub>${i}</sub></b>！`
})

// 裂项相消数据
const curQ = computed(() => qVals.value.slice(0, p.value + 1))
const diffs = computed(() => {
  const arr: { i: number; d: number }[] = []
  for (let i = 1; i <= p.value; i++) {
    arr.push({ i, d: curQ.value[i - 1] - curQ.value[i] })
  }
  return arr
})
const totalAdv = computed(() => Math.abs(curQ.value[0] - curQ.value[p.value]))
const signedSum = computed(() => curQ.value[0] - curQ.value[p.value])
const dPrimeAdv = computed(() => totalAdv.value / p.value)

function applyPreset(kind: 'linear' | 'jump' | 'flat') {
  if (kind === 'linear') qVals.value = [0.82, 0.69, 0.56, 0.43, 0.30, 0.22, 0.15]
  else if (kind === 'jump') qVals.value = [0.85, 0.84, 0.83, 0.31, 0.30, 0.29, 0.28]
  else qVals.value = [0.51, 0.50, 0.51, 0.50, 0.50, 0.51, 0.50]
}

// SVG 列坐标辅助
const colX = (idx: number) => {
  const total = p.value + 1
  const span = 620
  const step = span / Math.max(1, total - 1)
  return 50 + idx * step
}
</script>

<template>
  <Widget title="PRG 迭代拉伸与 Hybrid Argument（混合论证）沙盒">
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: mode === 'chain' }" @click="mode = 'chain'">① 浏览混合链 H<sub>0</sub> → H<sub>p</sub></button>
        <button :class="{ on: mode === 'reduce' }" @click="mode = 'reduce'">② 规约 D′ 视角（相邻两步）</button>
      </div>
      <div class="seg" style="margin-left:auto">
        <button v-for="v in [3, 4, 5]" :key="v" :class="{ on: p === v }" @click="setP(v)">p = {{ v }} 步</button>
      </div>
    </div>

    <!-- 控制区 -->
    <div v-if="mode === 'chain'" class="ctrl">
      <span style="font-size:13px;color:var(--ink-2)">选择混合分布：</span>
      <div class="seg">
        <button v-for="k in p + 1" :key="k - 1" :class="{ on: hIdx === k - 1 }" @click="hIdx = k - 1">
          H<sub>{{ k - 1 }}</sub>{{ k - 1 === 0 ? ' (Ĝ)' : (k - 1 === p ? ' (U)' : '') }}
        </button>
      </div>
    </div>

    <div v-else class="ctrl">
      <label>D′ 随机选中的步号 i = <b>{{ redI }}</b>
        <input v-model.number="redI" type="range" min="1" :max="p" style="width:120px">
      </label>
      <div class="seg">
        <button :class="{ on: redWorld === 'G' }" @click="redWorld = 'G'">输入 w = G(s) ⇒ 变成 H<sub>{{ redI - 1 }}</sub></button>
        <button :class="{ on: redWorld === 'r' }" @click="redWorld = 'r'">输入 w = r ⇒ 变成 H<sub>{{ redI }}</sub></button>
      </div>
    </div>

    <!-- 阶梯拉伸 SVG（呼应教材 Figure 7.1） -->
    <svg viewBox="0 0 720 236" style="width:100%;height:auto;display:block;margin:8px 0">
      <defs>
        <marker id="l09h-arr" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <path d="M0,0 L7,3.5 L0,7 z" style="fill:var(--accent)" />
        </marker>
        <marker id="l09h-dim" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <path d="M0,0 L7,3.5 L0,7 z" style="fill:var(--ink-3)" />
        </marker>
      </defs>

      <!-- 图例 -->
      <rect x="20" y="6" width="12" height="12" rx="3" style="fill:var(--ex-bg);stroke:var(--ex);stroke-width:1.4" />
      <text x="38" y="16" font-size="11.5" style="fill:var(--ink-2)">真随机独立抽取</text>
      <rect x="148" y="6" width="12" height="12" rx="3" style="fill:var(--accent-soft);stroke:var(--accent);stroke-width:1.4" />
      <text x="166" y="16" font-size="11.5" style="fill:var(--ink-2)">由 G 确定性生成</text>
      <rect v-if="mode === 'reduce'" x="284" y="6" width="12" height="12" rx="3" style="fill:var(--prin-bg);stroke:var(--prin);stroke-width:2" />
      <text v-if="mode === 'reduce'" x="302" y="16" font-size="11.5" style="fill:var(--prin);font-weight:700">外部挑战串 w = (σ{{ redI }}, s{{ redI }}) 嵌入位置</text>

      <!-- 每一列 t_0 .. t_p -->
      <g v-for="j in p + 1" :key="'col' + (j - 1)">
        <!-- 如果 j-1 < activeK，说明该列已被跳过（真随机直接从 activeK 开始），半透明虚化 -->
        <g :opacity="(j - 1) < activeK ? 0.25 : 1">
          <!-- 上方累积的 σ_1 .. σ_{j-1} -->
          <g v-for="b in (j - 1)" :key="'sig' + j + '_' + b">
            <rect
              :x="colX(j - 1) - 24"
              :y="136 - b * 20"
              width="48" height="18" rx="4"
              :style="{
                fill: (mode === 'reduce' && (j - 1) === redI && b === redI)
                  ? 'var(--prin-bg)'
                  : (b <= activeK ? 'var(--ex-bg)' : 'var(--accent-soft)'),
                stroke: (mode === 'reduce' && (j - 1) === redI && b === redI)
                  ? 'var(--prin)'
                  : (b <= activeK ? 'var(--ex)' : 'var(--accent)'),
                strokeWidth: (mode === 'reduce' && (j - 1) === redI && b === redI) ? 2 : 1.2
              }"
            />
            <text
              :x="colX(j - 1)"
              :y="149 - b * 20"
              text-anchor="middle" font-size="11" font-weight="600"
              :style="{ fill: b <= activeK ? 'var(--ex)' : 'var(--accent)' }"
            >σ{{ b }}</text>
          </g>

          <!-- 底部 n 位状态 s_{j-1} -->
          <rect
            :x="colX(j - 1) - 24" y="140" width="48" height="62" rx="6"
            :style="{
              fill: (mode === 'reduce' && (j - 1) === redI)
                ? 'var(--prin-bg)'
                : ((j - 1) <= activeK ? 'var(--ex-bg)' : 'var(--accent-soft)'),
              stroke: (mode === 'reduce' && (j - 1) === redI)
                ? 'var(--prin)'
                : ((j - 1) <= activeK ? 'var(--ex)' : 'var(--accent)'),
              strokeWidth: (mode === 'reduce' && (j - 1) === redI) ? 2.2 : 1.4
            }"
          />
          <text
            :x="colX(j - 1)" y="175" text-anchor="middle" font-size="13" font-weight="700"
            :style="{ fill: (j - 1) <= activeK ? 'var(--ex)' : 'var(--accent)' }"
          >s{{ j - 1 }}</text>

          <!-- 列脚标 t_j -->
          <text :x="colX(j - 1)" y="220" text-anchor="middle" font-size="12" style="fill:var(--ink-2)">
            {{ j - 1 === 0 ? 't₀ = s' : `t${j - 1}` }}
          </text>
        </g>

        <!-- 列间 G 转移箭头 -->
        <g v-if="j <= p" :opacity="j <= activeK ? 0.2 : 1">
          <line
            :x1="colX(j - 1) + 27" y1="171"
            :x2="colX(j) - 29" y2="171"
            :style="{
              stroke: j > activeK ? 'var(--accent)' : 'var(--ink-3)',
              strokeWidth: j > activeK ? 1.8 : 1.2
            }"
            :marker-end="j > activeK ? 'url(#l09h-arr)' : 'url(#l09h-dim)'"
          />
          <rect
            :x="(colX(j - 1) + colX(j)) / 2 - 12" y="159" width="24" height="22" rx="5"
            style="fill:var(--paper);stroke:var(--line)"
          />
          <text
            :x="(colX(j - 1) + colX(j)) / 2" y="174"
            text-anchor="middle" font-size="12" font-weight="700"
            :style="{ fill: j > activeK ? 'var(--accent)' : 'var(--ink-3)' }"
          >G</text>
        </g>
      </g>
    </svg>

    <div class="out prose" v-html="activeDesc" />

    <hr style="border:0;border-top:1px dashed var(--line);margin:14px 0">

    <!-- 下半部分：裂项相消互动 -->
    <div class="ctrl">
      <b style="font-size:14px;color:var(--ink)">裂项相消（Telescoping Sum）体验：拖动各 Hₖ 上 D 输出 1 的概率 qₖ</b>
      <div class="seg" style="margin-left:auto">
        <button @click="applyPreset('linear')">均匀递减</button>
        <button @click="applyPreset('jump')">某步突变</button>
        <button @click="applyPreset('flat')">几乎不可区分</button>
      </div>
    </div>

    <div class="tele-bars">
      <div v-for="(val, k) in curQ" :key="'q' + k" class="trow">
        <span class="tlbl">q<sub>{{ k }}</sub> = Pr[D(H<sub>{{ k }}</sub>)=1]</span>
        <input v-model.number="qVals[k]" type="range" min="0" max="1" step="0.01" class="tslider">
        <div class="track"><div class="fill" :style="{ width: `${val * 100}%`, background: k === 0 ? 'var(--accent)' : (k === p ? 'var(--ex)' : 'var(--prin)') }" /></div>
        <b>{{ val.toFixed(2) }}</b>
      </div>
    </div>

    <div class="out" style="margin:10px 0;font-size:13px">
      <span class="lbl">相邻项之和精确裂项相消：Σ (q<sub>i−1</sub> − q<sub>i</sub>) = q<sub>0</sub> − q<sub>p</sub></span>
      <div>
        <span v-for="(d, idx) in diffs" :key="d.i">
          <span v-if="idx > 0"> + </span>
          (q<sub>{{ d.i - 1 }}</sub>−q<sub>{{ d.i }}</sub> = <b>{{ d.d >= 0 ? '+' : '' }}{{ d.d.toFixed(2) }}</b>)
        </span>
        = <b>{{ signedSum >= 0 ? '+' : '' }}{{ signedSum.toFixed(2) }}</b> = q<sub>0</sub> − q<sub>{{ p }}</sub>
      </div>
    </div>

    <div class="stats">
      <div class="stat"><b class="bad-c">{{ totalAdv.toFixed(3) }}</b><span>D 区分 Ĝ 与 U 的总优势 |q<sub>0</sub> − q<sub>p</sub>|</span></div>
      <div class="stat"><b style="color:var(--prin)">{{ dPrimeAdv.toFixed(3) }}</b><span>规约 D′ 区分 G 与 U 的优势 |q<sub>0</sub> − q<sub>p</sub>| / p</span></div>
      <div class="stat"><b>{{ p }}×</b><span>优势衰减倍数 p(n)（多项式）</span></div>
    </div>
    <p class="widget-note" style="margin:0">
      无论中间的 q<sub>1</sub>,…,q<sub>p−1</sub> 怎么起伏（哪怕像“某步突变”那样全集中在一步），所有中间项正负相抵，D′ 的区分优势严格等于总优势除以多项式 p(n)——若总优势不可忽略，则 D′ 必然以不可忽略的优势攻破原 PRG G！
    </p>
  </Widget>
</template>

<style scoped>
.tele-bars { display: flex; flex-direction: column; gap: 6px; margin: 8px 0; }
.trow { display: grid; grid-template-columns: 155px 110px minmax(0, 1fr) 46px; gap: 8px; align-items: center; font-size: 12.5px; color: var(--ink-2); }
.tlbl { font-family: var(--vp-font-family-mono); }
.tslider { width: 100%; accent-color: var(--accent); }
.track { height: 12px; background: var(--line-2); border-radius: 6px; overflow: hidden; }
.fill { height: 100%; border-radius: 6px; transition: width .15s; }
.trow b { text-align: right; font-variant-numeric: tabular-nums; }
@media (max-width: 640px) {
  .trow { grid-template-columns: 130px 1fr 42px; }
  .track { display: none; }
}
</style>
