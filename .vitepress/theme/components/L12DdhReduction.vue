<script setup lang="ts">
import { ref, computed } from 'vue'
import { modPowNum } from '../lib/l12'

// 定理 11.18：El Gamal CPA 安全规约到 DDH 的交互式演示
// 群：p = 23, q = 11, g = 4（安全素数二次剩余子群）
const P = 23
const Q = 11
const G = 4
const ELEMS = [1, 2, 3, 4, 6, 8, 9, 12, 13, 16, 18]

const world = ref<'real' | 'rand'>('real')
const x = ref(6)
const y = ref(5)
const z = ref(2) // 独立随机指数 z（与 x*y mod 11 = 30 mod 11 = 8 不同）
const m0 = ref(4)
const m1 = ref(9)
const step = ref(0)

const calc = computed(() => {
  const h1 = modPowNum(G, x.value, P) // g^x
  const h2 = modPowNum(G, y.value, P) // g^y
  const xyModQ = (x.value * y.value) % Q
  const h3Real = modPowNum(G, xyModQ, P) // g^{xy}
  const h3Rand = modPowNum(G, z.value, P) // g^z
  const h3 = world.value === 'real' ? h3Real : h3Rand

  const c2If0 = (h3 * m0.value) % P
  const c2If1 = (h3 * m1.value) % P

  return { h1, h2, xyModQ, h3Real, h3Rand, h3, c2If0, c2If1 }
})

const STEPS = [
  '1. DDH 挑战者输入元组 (𝔾, q, g, h₁, h₂, h₃)',
  '2. 规约算法 D 将 pk = ⟨𝔾, q, g, h₁⟩ 交给敌手 𝒜',
  '3. 𝒜 选 (m₀, m₁)，D 抛 b 并喂密文 ⟨h₂, h₃ · m_b⟩',
  '4. 𝒜 猜 b′，若 b′ = b 则 D 输出 1（判为真实元组）'
]
</script>

<template>
  <Widget title="定理 11.18 规约透视：从 El Gamal 的 CPA 安全到 DDH 假设">
    <p class="widget-note">
      规约核心思路：把 DDH 挑战元组 <code>(h₁, h₂, h₃)</code> 直接塞进 El Gamal 加密流程——令公钥 <code>h = h₁ = g<sup>x</sup></code>，挑战密文 <code>c* = ⟨h₂, h₃ · m<sub>b</sub>⟩</code>。切换下方“真实世界 / 随机世界”观察两种分布下的概率差异：
    </p>

    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: world === 'real' }" @click="world = 'real'">真实世界：h₃ = g<sup>xy</sup>（真实 El Gamal）</button>
        <button :class="{ on: world === 'rand' }" @click="world = 'rand'">随机世界：h₃ = g<sup>z</sup>（完美保密 Π̃）</button>
      </div>
    </div>

    <div class="ctrl">
      <label>x = <b>{{ x }}</b> <input v-model.number="x" type="range" min="1" max="10" style="width:90px"></label>
      <label>y = <b>{{ y }}</b> <input v-model.number="y" type="range" min="1" max="10" style="width:90px"></label>
      <label v-if="world === 'rand'">独立 z = <b>{{ z }}</b> <input v-model.number="z" type="range" min="1" max="10" style="width:90px"></label>
      <label>m₀
        <select v-model.number="m0">
          <option v-for="el in ELEMS" :key="el" :value="el">{{ el }}</option>
        </select>
      </label>
      <label>m₁
        <select v-model.number="m1">
          <option v-for="el in ELEMS" :key="el" :value="el">{{ el }}</option>
        </select>
      </label>
    </div>

    <!-- 规约架构 SVG -->
    <svg viewBox="0 0 650 185" style="width:100%;height:auto;display:block;margin:8px 0">
      <defs>
        <marker id="l12-ddh-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" style="fill:var(--ink-3)" />
        </marker>
      </defs>

      <!-- DDH 挑战者 -->
      <rect x="10" y="24" width="136" height="130" rx="10" :style="{ fill: step === 0 ? 'var(--prin-bg)' : 'var(--vp-c-bg)', stroke: step === 0 ? 'var(--prin)' : 'var(--line)', strokeWidth: step === 0 ? 2 : 1 }" />
      <text x="78" y="48" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--prin)">DDH 挑战者</text>
      <text x="78" y="72" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">h₁ = gˣ = {{ calc.h1 }}</text>
      <text x="78" y="92" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">h₂ = gʸ = {{ calc.h2 }}</text>
      <text x="78" y="112" text-anchor="middle" font-size="11" font-weight="700" :style="{ fill: world === 'real' ? 'var(--def)' : 'var(--ex)' }">
        h₃ = {{ world === 'real' ? `gˣʸ = ${calc.h3}` : `gᶻ = ${calc.h3}` }}
      </text>
      <text x="78" y="138" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">p=23, q=11, g=4</text>

      <!-- 箭头 挑战者 -> D -->
      <line x1="146" y1="88" x2="186" y2="88" style="stroke:var(--ink-3);stroke-width:1.6" marker-end="url(#l12-ddh-arr)" />

      <!-- 规约区分器 D -->
      <rect x="190" y="14" width="234" height="154" rx="10" :style="{ fill: step === 1 || step === 2 ? 'var(--accent-soft)' : 'var(--vp-c-bg)', stroke: step === 1 || step === 2 ? 'var(--accent)' : 'var(--line)', strokeWidth: step === 1 || step === 2 ? 2 : 1 }" />
      <text x="307" y="37" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--accent)">规约区分器 D（扮演 EAV 挑战者）</text>
      <text x="307" y="60" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">1. 转发 pk = ⟨p, q, g, h₁={{ calc.h1 }}⟩</text>
      <text x="307" y="82" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">2. 收到 (m₀={{ m0 }}, m₁={{ m1 }})，抛 b ← {0,1}</text>
      <text x="307" y="104" text-anchor="middle" font-size="11" font-weight="700" style="fill:var(--ink)">3. 构造 c* = ⟨h₂, h₃ · m_b⟩</text>
      <text x="307" y="124" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">
        b=0 ⇒ ⟨{{ calc.h2 }}, {{ calc.c2If0 }}⟩ · b=1 ⇒ ⟨{{ calc.h2 }}, {{ calc.c2If1 }}⟩
      </text>
      <text x="307" y="149" text-anchor="middle" font-size="11" :style="{ fill: step === 3 ? 'var(--warn)' : 'var(--ink-2)' }">
        4. 若 b′ = b 输出 1；否则输出 0
      </text>

      <!-- 双向箭头 D <-> A -->
      <line x1="424" y1="62" x2="476" y2="62" style="stroke:var(--ink-3);stroke-width:1.5" marker-end="url(#l12-ddh-arr)" />
      <text x="450" y="54" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">pk, c*</text>
      <line x1="476" y1="116" x2="424" y2="116" style="stroke:var(--ink-3);stroke-width:1.5" marker-end="url(#l12-ddh-arr)" />
      <text x="450" y="132" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">(m₀,m₁), b′</text>

      <!-- 敌手 A -->
      <rect x="480" y="24" width="158" height="130" rx="10" :style="{ fill: step === 3 ? 'var(--warn-bg)' : 'var(--vp-c-bg)', stroke: step === 3 ? 'var(--warn)' : 'var(--line)', strokeWidth: step === 3 ? 2 : 1 }" />
      <text x="559" y="54" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--warn)">CPA 敌手 𝒜</text>
      <text x="559" y="80" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">试图分辨 c*</text>
      <text x="559" y="100" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">加密的是 m₀ 还是 m₁</text>
      <text x="559" y="130" text-anchor="middle" font-size="11" font-weight="700" :style="{ fill: world === 'real' ? 'var(--def)' : 'var(--ex)' }">
        {{ world === 'real' ? '胜率 = Pr[PubK^eav = 1]' : '胜率 ≡ 1/2（严格完美保密）' }}
      </text>
    </svg>

    <div class="ctrl">
      <div class="seg">
        <button v-for="(s, i) in STEPS" :key="i" :class="{ on: step === i }" @click="step = i">步 {{ i + 1 }}</button>
      </div>
      <span class="widget-note" style="margin:0;flex:1">{{ STEPS[step] }}</span>
    </div>

    <div class="out prose" style="margin-top:8px">
      <template v-if="world === 'real'">
        <b>真实元组 (g<sup>x</sup>, g<sup>y</sup>, g<sup>xy</sup>)</b>：<code>h₃ = g<sup>xy</sup> = h<sup>y</sup></code>，此时 D 喂给 𝒜 的 <code>⟨g<sup>y</sup>, g<sup>xy</sup>·m<sub>b</sub>⟩</code> 与真实 El Gamal 加密分布<b>完全一致</b>！故 <code>Pr[D(g<sup>x</sup>, g<sup>y</sup>, g<sup>xy</sup>) = 1] = Pr[PubK<sup>eav</sup><sub>𝒜,Π</sub>(n) = 1]</code>。
      </template>
      <template v-else>
        <b>随机元组 (g<sup>x</sup>, g<sup>y</sup>, g<sup>z</sup>)</b>：独立均匀的 <code>g<sup>z</sup> ∈ 𝔾</code> 与任意 <code>m<sub>b</sub> ∈ 𝔾</code> 相乘（群上“一次一密”）所得 <code>c₂ = g<sup>z</sup>·m<sub>b</sub></code> 在 𝔾 上<b>严格均匀分布且独立于 b</b>！即使算力无限的 𝒜 猜中概率也<b>精确等于 1/2</b>。由 DDH 假设，两世界概率之差可忽略，故 <code>Pr[PubK<sup>eav</sup><sub>𝒜,Π</sub>(n) = 1] ≤ 1/2 + negl(n)</code>！
      </template>
    </div>
  </Widget>
</template>
