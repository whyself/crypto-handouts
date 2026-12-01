<script setup lang="ts">
import { ref, computed } from 'vue'

const step = ref(0)

const STEPS = [
  {
    t: '目标与事件拆分',
    hl: ['A', 'pipe', 'split'],
    d: '设敌手 A 攻击 Hash-and-MAC 方案 Π′：A 查询消息集合 Q = {m₁,…,m_q} 并获得合法标签，最终输出伪造 (m*, t*)（要求 m* ∉ Q 且 Vrfy′(m*, t*) = 1）。定义事件 <b>Coll</b>：存在某个 m ∈ Q 使得 Hˢ(m*) = Hˢ(m)。按 Coll 是否发生，将伪造事件一分为二。'
  },
  {
    t: '全概率上界拆分',
    hl: ['split', 'c1', 'c2'],
    d: '由集合分解与联合界：<b>Pr[Mac-forge<sub>A,Π′</sub>(n) = 1] = Pr[Forge ∧ Coll] + Pr[Forge ∧ ¬Coll]</b>。只要分别证明这两项各自都 ≤ negl(n)，二者相加就仍可忽略！'
  },
  {
    t: 'Case 1：归约到抗碰撞（构造 B₁）',
    hl: ['c1', 'b1', 'A'],
    d: '若发生 Forge ∧ Coll，说明存在 m ∈ Q 使 m ≠ m* 但 Hˢ(m) = Hˢ(m*)。构造碰撞敌手 B₁(s)：自己均匀选秘密 MAC 密钥 k ← {0,1}ⁿ，用 (k, s) 完美模拟 Π′ 的 Mac′ 预言机回答 A 的全部查询并记录 Q。A 输出 (m*, t*) 后，B₁ 扫描 Q 找到与 m* 哈希相等的 m 并输出 (m, m*)。故 Pr[Forge ∧ Coll] ≤ Pr[Hash-coll<sub>B₁,Π_H</sub> = 1] ≤ negl₁(n)。'
  },
  {
    t: 'Case 2：归约到定长 MAC（构造 B₂）',
    hl: ['c2', 'b2', 'A'],
    d: '若发生 Forge ∧ ¬Coll，则对所有 m ∈ Q 都有 Hˢ(m*) ≠ Hˢ(m)，即摘要 h* = Hˢ(m*) 从未向底层定长 MAC 查询过！构造定长 MAC 伪造者 B₂（拥有 Mac_k(·) 预言机）：自己运行 Gen_H(1ⁿ) 生成公开键 s；每当 A 查询 mᵢ，B₂ 先算 hᵢ = Hˢ(mᵢ) 再向 Mac_k 预言机询问得到 tᵢ 返回给 A；A 输出 (m*, t*) 后，B₂ 输出 (Hˢ(m*), t*)。因 h* 未被查询过且 Vrfy_k(h*, t*) = 1，B₂ 完美伪造！'
  },
  {
    t: '合并结论（定理 5.6 证毕）',
    hl: ['split', 'c1', 'c2', 'b1', 'b2', 'sum'],
    d: '由定长 MAC Π 安全得 Pr[Forge ∧ ¬Coll] ≤ Pr[Mac-forge<sub>B₂,Π</sub> = 1] ≤ negl₂(n)。两项相加：Pr[Mac-forge<sub>A,Π′</sub>(n) = 1] ≤ negl₁(n) + negl₂(n) = negl(n)。∎ 注意为什么两项缺一不可：若 H 不抗碰撞，Case 1 失效（直接撞同摘要复用旧标签）；若底层 Π 不安全，Case 2 失效。'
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
  <Widget title="定理 5.6 证明地图：Hash-and-MAC 的双分支归约">
    <div class="ctrl">
      <button class="btn" :disabled="step === 0" @click="step--">← 上一步</button>
      <button class="btn primary" :disabled="step === STEPS.length - 1" @click="step++">下一步 →</button>
      <span style="font-size:13px;color:var(--ink-3)">第 {{ step + 1 }} / {{ STEPS.length }} 步：<b style="color:var(--accent)">{{ cur.t }}</b></span>
    </div>

    <svg viewBox="0 0 700 285" style="width:100%;height:auto;display:block">
      <defs>
        <marker id="l08hm-a" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" style="fill:var(--ink-3)" />
        </marker>
      </defs>

      <!-- 顶部流水线 -->
      <rect x="20" y="10" width="660" height="44" rx="9" :style="boxStyle('pipe', 'var(--bg2)', 'var(--accent)')" />
      <text x="350" y="37" text-anchor="middle" font-size="13.5" font-weight="600" style="fill:var(--ink)">
        任意长消息 m ∈ {0,1}*  ──Hˢ──▶  定长摘要 h = Hˢ(m) ∈ {0,1}^l(n)  ──Mac_k──▶  标签 t
      </text>

      <!-- 伪造者 A -->
      <rect x="20" y="88" width="150" height="106" rx="10" :style="boxStyle('A', 'var(--warn-bg)', 'var(--warn)')" />
      <text x="95" y="120" text-anchor="middle" font-size="14" font-weight="700" style="fill:var(--warn)">Π′ 伪造者 A</text>
      <text x="95" y="144" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">查询集合 Q</text>
      <text x="95" y="164" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">伪造 (m*, t*)</text>
      <text x="95" y="182" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">m* ∉ Q</text>

      <!-- 分叉节点 -->
      <line x1="172" y1="141" x2="226" y2="141" style="stroke:var(--ink-3)" stroke-width="1.5" marker-end="url(#l08hm-a)" />
      <rect x="230" y="105" width="144" height="72" rx="10" :style="boxStyle('split', 'var(--accent-soft)', 'var(--accent)')" />
      <text x="302" y="132" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--accent)">是否存在 m ∈ Q</text>
      <text x="302" y="152" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--accent)">使 Hˢ(m*) = Hˢ(m)？</text>
      <text x="302" y="169" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">事件 Coll vs ¬Coll</text>

      <!-- Case 1 分支 -->
      <path d="M374,124 L424,96" style="fill:none;stroke:var(--ink-3)" stroke-width="1.5" marker-end="url(#l08hm-a)" />
      <text x="394" y="100" font-size="11" font-weight="700" style="fill:var(--ex)">是 (Coll)</text>
      <rect x="428" y="68" width="252" height="86" rx="10" :style="boxStyle('c1', 'var(--ex-bg)', 'var(--ex)')" />
      <text x="554" y="90" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--ex)">Case 1：归约算法 B₁ 攻破 H</text>
      <text x="554" y="111" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">输入 s；自选 k 模拟 Mac′ 预言机</text>
      <text x="554" y="129" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">输出碰撞对 (m, m*) ⇒ 违背抗碰撞</text>
      <text x="554" y="146" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">Pr[Forge ∧ Coll] ≤ negl₁(n)</text>

      <!-- Case 2 分支 -->
      <path d="M374,158 L424,196" style="fill:none;stroke:var(--ink-3)" stroke-width="1.5" marker-end="url(#l08hm-a)" />
      <text x="392" y="196" font-size="11" font-weight="700" style="fill:var(--prin)">否 (¬Coll)</text>
      <rect x="428" y="170" width="252" height="92" rx="10" :style="boxStyle('c2', 'var(--prin-bg)', 'var(--prin)')" />
      <text x="554" y="192" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--prin)">Case 2：归约算法 B₂ 攻破定长 Π</text>
      <text x="554" y="213" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">自选 s；用 Mac_k 预言机代算 Mac_k(Hˢ(mᵢ))</text>
      <text x="554" y="231" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">输出新摘要伪造 (Hˢ(m*), t*) ⇒ 违背 Π 安全</text>
      <text x="554" y="249" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">Pr[Forge ∧ ¬Coll] ≤ negl₂(n)</text>

      <!-- 左下总结式 -->
      <rect x="20" y="214" width="354" height="48" rx="8" :style="boxStyle('sum', 'var(--bg2)', 'var(--accent)')" />
      <text x="197" y="235" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--ink)">总伪造概率上界</text>
      <text x="197" y="253" text-anchor="middle" font-size="11.5" style="fill:var(--accent)">Pr[Mac-forge_A,Π′ = 1] ≤ negl₁(n) + negl₂(n) = negl(n)</text>
    </svg>

    <div class="out prose" v-html="cur.d" />
  </Widget>
</template>

<style scoped>
.btn:disabled { opacity: .45; cursor: not-allowed; }
</style>
