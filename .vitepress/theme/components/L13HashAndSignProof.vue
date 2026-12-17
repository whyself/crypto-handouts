<script setup lang="ts">
import { ref, computed } from 'vue'

const step = ref(0)

const STEPS = [
  {
    t: '构造与事件拆分',
    hl: ['pipe', 'A', 'split'],
    d: 'Hash-and-Sign 方案 Π′ 的公钥为 (pk, s)、私钥为 sk；签名时先算摘要 h = Hˢ(m) ∈ {0,1}ˡ⁽ⁿ⁾ 再输出 σ ← Sign_sk(h)。设敌手 A 拿到 (pk, s) 并查询集合 Q = {m₁,…,m_q} 后，输出伪造 (m*, σ*)（m* ∉ Q 且 Vrfy_pk(Hˢ(m*), σ*) = 1）。定义事件 <b>Coll</b>：存在某个 m ∈ Q 使得 Hˢ(m*) = Hˢ(m)。'
  },
  {
    t: '全概率拆分',
    hl: ['split', 'c1', 'c2'],
    d: '将成功伪造事件按 Coll 是否发生拆成互斥的两部分：<b>Pr[Sig-forge<sub>A,Π′</sub>(n) = 1] = Pr[Forge ∧ Coll] + Pr[Forge ∧ ¬Coll]</b>。下面分别构造两个 PPT 归约算法 B₁ 和 B₂，证明这两项各自均可忽略。'
  },
  {
    t: 'Case 1：归约到 H 的抗碰撞性（构造 B₁）',
    hl: ['c1', 'A'],
    d: '碰撞敌手 B₁ 接收哈希密钥 s：B₁ <b>自己运行 Gen(1ⁿ)</b> 生成 (pk, sk)，把 (pk, s) 交给 A；每当 A 查询消息 mᵢ，B₁ 用自己手里的私钥 sk 直接算 σᵢ ← Sign_sk(Hˢ(mᵢ)) 回答，同时记录 Q。A 输出 (m*, σ*) 后，若 Coll 发生，B₁ 扫描 Q 找到 m ∈ Q 满足 Hˢ(m) = Hˢ(m*) 且 m ≠ m*，输出碰撞对 (m, m*)！因此 <b>Pr[Forge ∧ Coll] ≤ Pr[Hash-coll<sub>B₁,Π_H</sub>(n) = 1] ≤ negl₁(n)</b>。'
  },
  {
    t: 'Case 2：归约到定长签名 Π 的安全性（构造 B₂）',
    hl: ['c2', 'A'],
    d: '伪造敌手 B₂ 接收挑战公钥 pk 与定长签名预言机 Sign_sk(·)：B₂ <b>自己运行 Gen_H(1ⁿ)</b> 生成哈希键 s，把 (pk, s) 交给 A；每当 A 查询 mᵢ，B₂ 先算 hᵢ = Hˢ(mᵢ)，再把 hᵢ 交给预言机 Sign_sk(·) 拿到 σᵢ 返回给 A。A 输出 (m*, σ*) 后，B₂ 输出 (h*, σ*)（其中 h* = Hˢ(m*)）。若 Forge ∧ ¬Coll 发生，则 h* ∉ {Hˢ(m) : m ∈ Q} 且 Vrfy_pk(h*, σ*) = 1，B₂ 完美伪造！因此 <b>Pr[Forge ∧ ¬Coll] ≤ Pr[Sig-forge<sub>B₂,Π</sub>(n) = 1] ≤ negl₂(n)</b>。'
  },
  {
    t: '合并结论（定理 12.4 证毕）',
    hl: ['split', 'c1', 'c2', 'sum'],
    d: '两项相加得 <b>Pr[Sig-forge<sub>A,Π′</sub>(n) = 1] ≤ negl₁(n) + negl₂(n) = negl(n)</b>，故 Hash-and-Sign 是任意长消息的安全签名方案！注意两个条件缺一不可：若 H 不抗碰撞，敌手只需找到 Hˢ(m₁)=Hˢ(m₂)，查询 m₁ 的签名即可直接复用为 m₂ 的合法签名（仅抗第二原像是不够的，因为敌手可自由选择查询消息 m₁）。'
  }
]

const cur = computed(() => STEPS[step.value])
const on = (k: string) => cur.value.hl.includes(k)
const boxStyle = (k: string, bg: string, stroke: string) => ({
  fill: on(k) ? bg : 'var(--vp-c-bg)',
  stroke: on(k) ? stroke : 'var(--line)',
  strokeWidth: on(k) ? 2.2 : 1.2
})
</script>

<template>
  <Widget title="定理 12.4 证明地图：Hash-and-Sign 的双分支归约">
    <div class="ctrl">
      <button class="btn" :disabled="step === 0" @click="step--">← 上一步</button>
      <button class="btn primary" :disabled="step === STEPS.length - 1" @click="step++">下一步 →</button>
      <span style="font-size:13px;color:var(--ink-3)">
        第 {{ step + 1 }} / {{ STEPS.length }} 步：<b style="color:var(--accent)">{{ cur.t }}</b>
      </span>
    </div>

    <svg viewBox="0 0 700 288" style="width:100%;height:auto;display:block">
      <defs>
        <marker id="l13hs-a" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" style="fill:var(--ink-3)" />
        </marker>
      </defs>

      <!-- 顶部流水线 -->
      <rect x="20" y="10" width="660" height="44" rx="9" :style="boxStyle('pipe', 'var(--bg2)', 'var(--accent)')" />
      <text x="350" y="37" text-anchor="middle" font-size="13.5" font-weight="600" style="fill:var(--ink)">
        任意长消息 m ∈ {0,1}*  ──Hˢ──▶  定长摘要 h = Hˢ(m) ∈ {0,1}ˡ⁽ⁿ⁾  ──Sign_sk──▶  签名 σ
      </text>

      <!-- 伪造者 A -->
      <rect x="20" y="88" width="150" height="106" rx="10" :style="boxStyle('A', 'var(--warn-bg)', 'var(--warn)')" />
      <text x="95" y="118" text-anchor="middle" font-size="14" font-weight="700" style="fill:var(--warn)">Π′ 伪造者 A</text>
      <text x="95" y="140" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">拿到公钥 (pk, s)</text>
      <text x="95" y="160" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">查询 Q，伪造 (m*, σ*)</text>
      <text x="95" y="180" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">m* ∉ Q 且验签为 1</text>

      <!-- 分叉节点 -->
      <line x1="172" y1="141" x2="226" y2="141" style="stroke:var(--ink-3)" stroke-width="1.5" marker-end="url(#l13hs-a)" />
      <rect x="230" y="105" width="144" height="72" rx="10" :style="boxStyle('split', 'var(--accent-soft)', 'var(--accent)')" />
      <text x="302" y="131" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--accent)">是否存在 m ∈ Q</text>
      <text x="302" y="151" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--accent)">使 Hˢ(m*) = Hˢ(m)？</text>
      <text x="302" y="169" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">事件 Coll vs ¬Coll</text>

      <!-- Case 1 分支 -->
      <path d="M374,124 L424,96" style="fill:none;stroke:var(--ink-3)" stroke-width="1.5" marker-end="url(#l13hs-a)" />
      <text x="394" y="100" font-size="11" font-weight="700" style="fill:var(--ex)">是 (Coll)</text>
      <rect x="428" y="68" width="252" height="88" rx="10" :style="boxStyle('c1', 'var(--ex-bg)', 'var(--ex)')" />
      <text x="554" y="90" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--ex)">Case 1：B₁ 攻破 H 抗碰撞性</text>
      <text x="554" y="111" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">输入 s；自造 (pk, sk) 完美模拟 Sign′</text>
      <text x="554" y="129" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">输出碰撞对 (m, m*) ⇒ 违背 CRHF</text>
      <text x="554" y="147" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">Pr[Forge ∧ Coll] ≤ negl₁(n)</text>

      <!-- Case 2 分支 -->
      <path d="M374,158 L424,196" style="fill:none;stroke:var(--ink-3)" stroke-width="1.5" marker-end="url(#l13hs-a)" />
      <text x="392" y="196" font-size="11" font-weight="700" style="fill:var(--prin)">否 (¬Coll)</text>
      <rect x="428" y="170" width="252" height="92" rx="10" :style="boxStyle('c2', 'var(--prin-bg)', 'var(--prin)')" />
      <text x="554" y="192" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--prin)">Case 2：B₂ 攻破定长签名 Π</text>
      <text x="554" y="213" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">输入 pk；自选 s，调用 Sign_sk(Hˢ(mᵢ))</text>
      <text x="554" y="231" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">输出新摘要伪造 (Hˢ(m*), σ*) ⇒ 违背 Π</text>
      <text x="554" y="249" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">Pr[Forge ∧ ¬Coll] ≤ negl₂(n)</text>

      <!-- 左下总结式 -->
      <rect x="20" y="214" width="354" height="48" rx="8" :style="boxStyle('sum', 'var(--bg2)', 'var(--accent)')" />
      <text x="197" y="235" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--ink)">总伪造概率上界</text>
      <text x="197" y="253" text-anchor="middle" font-size="11.5" style="fill:var(--accent)">Pr[Sig-forge_A,Π′(n) = 1] ≤ negl₁(n) + negl₂(n) = negl(n)</text>
    </svg>

    <div class="out prose" v-html="cur.d" />
  </Widget>
</template>

<style scoped>
.btn:disabled { opacity: .45; cursor: not-allowed; }
</style>
