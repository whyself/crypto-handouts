<script setup lang="ts">
import { ref, computed, onBeforeUnmount } from 'vue'

const world = ref<'ddh' | 'rand'>('ddh')
const step = ref(0)
const eps = ref(0.18)
const playing = ref(false)
let timer: ReturnType<typeof setInterval> | null = null

const STEPS = [
  {
    t: '0. DDH 挑战者向区分器 D 发来元组',
    d: '外部 DDH 挑战者运行 G(1ⁿ) 得到 (G, q, g)，均匀选 x, y ∈ Z_q。在世界 0 发送真实元组 (G, q, g, g^x, g^y, g^(xy))；在世界 1 另选均匀 z ∈ Z_q 发送随机元组 (G, q, g, g^x, g^y, g^z)。D 收到 (G, q, g, h₁, h₂, h₃)，但不知道它来自哪个世界。'
  },
  {
    t: '1. D 把 (h₁, h₂) 包装为 DH 抄本，把 h₃ 当作挑战密钥 k̂',
    d: 'D 根本不需要知道 x 或 y！它直接令 trans := (G, q, g, h₁, h₂) 与 k̂ := h₃，原封不动喂给黑盒敌手 A。'
  },
  {
    t: '2. 分布精确对应（规约的灵魂）',
    d: '世界 0（h₃ = g^(xy)）下，A 看到的 (trans, k̂) 与安全实验 KÊ-eav 中 b = 0 的视图分布完全一致；世界 1（h₃ = g^z 为 G 中均匀元素）下，A 看到的分布与 b = 1 时完全一致！'
  },
  {
    t: '3. A 输出猜测比特 b′ ∈ {0, 1}',
    d: '黑盒敌手 A 试图判断 k̂ 是真实密钥（输出 b′ = 0）还是随机群元（输出 b′ = 1）。'
  },
  {
    t: '4. D 依据 b′ 做出 DDH 判决并结算优势',
    d: 'D 直接输出 1 − b′（即当 A 猜“真密钥” b′ = 0 时 D 猜“真实 DDH 元组”输出 1；A 猜“随机” b′ = 1 时 D 输出 0）。于是 D 的 DDH 区分优势恰好等于 2·ε(n)！'
  }
]

const worldExplain = computed(() => {
  if (world.value === 'ddh') {
    return '当前处于世界 0（真实 DDH 元组 h₃ = g^(xy)）：对应 KÊ-eav 实验中 b = 0。若 A 攻击成功概率为 1/2 + ε，且对称分析下 Pr[A 输出 0 | b = 0] = p₀，则 D 输出 1 的概率恰为 p₀。'
  }
  return '当前处于世界 1（随机三元组 h₃ = g^z）：对应 KÊ-eav 实验中 b = 1。此时 D 输出 1 的概率恰为 Pr[A 输出 0 | b = 1] = 1 − Pr[A 输出 1 | b = 1] = 1 − p₁。两世界之差 |p₀ − (1 − p₁)| = |(p₀ + p₁) − 1| = 2·|Pr[KÊ-eav = 1] − 1/2| = 2ε！'
})

// 设平均意义下 p0 = p1 = 0.5 + eps，方便数值直观展示
const pDdh1 = computed(() => Math.min(1, 0.5 + eps.value))
const pRand1 = computed(() => Math.max(0, 0.5 - eps.value))
const ddhAdv = computed(() => Math.abs(pDdh1.value - pRand1.value))

function togglePlay() {
  if (playing.value) { stop(); return }
  step.value = 0
  playing.value = true
  timer = setInterval(() => {
    if (step.value >= 4) stop()
    else step.value++
  }, 1500)
}
function stop() {
  playing.value = false
  if (timer) { clearInterval(timer); timer = null }
}
onBeforeUnmount(stop)

const reached = (k: number) => step.value >= k
</script>

<template>
  <Widget title="定理 10.3 规约构造：用 KÊ-eav 敌手 A 构造 DDH 区分器 D">
    <p class="widget-note">对比 DDH 的两个输入世界与修改版安全实验 KÊ-eav 的 b = 0 / b = 1 两个分支，理解为何 DDH 困难直接蕴含 DH 被动安全。</p>

    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: world === 'ddh' }" @click="world = 'ddh'">世界 0：真实元组 (g^x, g^y, g^(xy))</button>
        <button :class="{ on: world === 'rand' }" @click="world = 'rand'">世界 1：随机元组 (g^x, g^y, g^z)</button>
      </div>
      <button class="btn primary" @click="togglePlay">{{ playing ? '暂停' : '▶ 播放' }}</button>
      <button class="btn" :disabled="step <= 0" @click="step--">← 上一步</button>
      <button class="btn" :disabled="step >= 4" @click="step++">下一步 →</button>
    </div>

    <svg viewBox="0 0 720 264" style="width:100%;height:auto;display:block;background:var(--vp-c-bg);border:1px solid var(--line);border-radius:10px">
      <defs>
        <marker id="l11r-k" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" style="fill:var(--ink)" />
        </marker>
        <marker id="l11r-a" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" style="fill:var(--accent)" />
        </marker>
        <marker id="l11r-e" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" style="fill:var(--ex)" />
        </marker>
      </defs>

      <!-- 外部 DDH 挑战者 -->
      <rect x="14" y="64" width="154" height="122" rx="12" style="fill:var(--prin-bg);stroke:var(--prin);stroke-width:1.6" />
      <text x="91" y="92" text-anchor="middle" font-size="13.5" font-weight="700" style="fill:var(--prin)">DDH 挑战者</text>
      <text x="91" y="114" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">(G, q, g) ← G(1ⁿ)</text>
      <text x="91" y="134" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">h₁ = g^x, h₂ = g^y</text>
      <text x="91" y="156" text-anchor="middle" font-size="12" font-weight="700"
        :style="{ fill: world === 'ddh' ? 'var(--ex)' : 'var(--accent)' }">
        {{ world === 'ddh' ? 'h₃ = g^(xy)（真）' : 'h₃ = g^z（随机）' }}
      </text>
      <text x="91" y="176" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">
        {{ world === 'ddh' ? '对应 b = 0' : '对应 b = 1' }}
      </text>

      <!-- D 大框 -->
      <rect x="218" y="18" width="486" height="228" rx="14" style="fill:var(--paper);stroke:var(--ink-2);stroke-width:1.6" />
      <text x="236" y="42" font-size="14.5" font-weight="700" style="fill:var(--ink)">规约算法 D（DDH 区分器，PPT）</text>

      <!-- 包装器模块 -->
      <rect x="242" y="66" width="212" height="156" rx="10"
        :style="{ fill: reached(1) ? 'var(--accent-soft)' : 'var(--vp-c-bg)', stroke: 'var(--accent)', strokeWidth: 1.5 }" />
      <text x="348" y="90" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--accent)">输入转接（零额外群运算）</text>
      <text v-if="reached(1)" x="348" y="118" text-anchor="middle" font-size="12" style="fill:var(--ink)">trans := (G, q, g, h₁, h₂)</text>
      <text v-if="reached(1)" x="348" y="140" text-anchor="middle" font-size="12" style="fill:var(--ink)">k̂ := h₃</text>
      <text v-if="reached(2)" x="348" y="168" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">
        {{ world === 'ddh' ? '分布 ≡ KÊ-eav (b = 0)' : '分布 ≡ KÊ-eav (b = 1)' }}
      </text>
      <text v-if="reached(4)" x="348" y="204" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--ex)">
        输出 1 − b′（b′=0 ⇒ 判真）
      </text>

      <!-- 黑盒敌手 A -->
      <rect x="536" y="66" width="146" height="156" rx="10" style="fill:var(--warn-bg);stroke:var(--warn);stroke-width:1.6" />
      <text x="609" y="114" text-anchor="middle" font-size="24" font-style="italic" font-weight="700" style="fill:var(--warn)">A</text>
      <text x="609" y="140" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">KÊ-eav 敌手</text>
      <text x="609" y="158" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">（黑盒调用一次）</text>

      <!-- 箭头 0: 外部 -> D -->
      <g :opacity="reached(0) ? 1 : 0.15">
        <line x1="168" y1="125" x2="238" y2="125" style="stroke:var(--accent);stroke-width:2.2" marker-end="url(#l11r-a)" />
        <text x="203" y="114" text-anchor="middle" font-size="11" font-weight="700" style="fill:var(--accent)">(h₁,h₂,h₃)</text>
      </g>

      <!-- 箭头 1: 包装器 -> A -->
      <g :opacity="reached(1) ? 1 : 0.15">
        <line x1="456" y1="108" x2="532" y2="108" style="stroke:var(--ink);stroke-width:1.8" marker-end="url(#l11r-k)" />
        <text x="494" y="99" text-anchor="middle" font-size="11.5" font-weight="600" style="fill:var(--ink)">trans, k̂</text>
      </g>

      <!-- 箭头 3: A -> 包装器 -->
      <g :opacity="reached(3) ? 1 : 0.15">
        <line x1="534" y1="184" x2="458" y2="184" style="stroke:var(--ink);stroke-width:1.8" marker-end="url(#l11r-k)" />
        <text x="494" y="175" text-anchor="middle" font-size="12" font-weight="600" style="fill:var(--ink)">b′</text>
      </g>

      <!-- 箭头 4: D 输出 -->
      <g :opacity="reached(4) ? 1 : 0.15">
        <line x1="242" y1="208" x2="146" y2="246" style="stroke:var(--ex);stroke-width:2.2" marker-end="url(#l11r-e)" />
        <text x="160" y="220" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--ex)">输出 1 − b′</text>
      </g>
    </svg>

    <div class="out prose" style="margin-top:10px">
      <b>{{ STEPS[step].t }}：</b>{{ STEPS[step].d }}
    </div>
    <div class="out prose" style="margin-top:8px">
      {{ worldExplain }}
    </div>

    <div class="ctrl">
      <label>
        设 A 在 KÊ-eav 中的优势 ε(n) = Pr[胜] − 1/2 = <b>{{ eps.toFixed(2) }}</b>
        <input v-model.number="eps" type="range" min="0" max="0.5" step="0.01">
      </label>
    </div>

    <div class="stats">
      <div class="stat"><b>{{ (0.5 + eps).toFixed(2) }}</b><span>A 的胜率 = 1/2 + ε</span></div>
      <div class="stat"><b>{{ pDdh1.toFixed(2) }}</b><span>示意 Pr[D(真) = 1]</span></div>
      <div class="stat"><b>{{ pRand1.toFixed(2) }}</b><span>示意 Pr[D(随机) = 1]</span></div>
      <div class="stat"><b :class="eps > 0 ? 'bad-c' : 'ok-c'">{{ ddhAdv.toFixed(2) }}</b><span>D 的 DDH 区分优势 = 2ε</span></div>
    </div>
  </Widget>
</template>
