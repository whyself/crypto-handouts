<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  basicCbcMacTrace,
  lengthPrependedCbcMac,
  twoKeyCbcMac,
  hex,
  parseHex,
  randInt
} from '../lib/l07'

// Basic CBC-MAC 计算链路、变长扩展伪造、以及两种安全变体对比
type Variant = 'basic' | 'append-len' | 'prepend-len' | 'two-key'

const k1 = ref(0x2c8f41d9)
const k2 = ref(0x9a3b6e15)
const variant = ref<Variant>('basic')
const m1Hex = ref('4142') // "AB"
const m2Hex = ref('4344') // "CD"

const m1 = computed(() => parseHex(m1Hex.value, 16) ?? 0x4142)
const m2 = computed(() => parseHex(m2Hex.value, 16) ?? 0x4344)

// 第一步：查询 1 块消息 m1 和 1 块消息 m2 的标签
const basic1 = computed(() => basicCbcMacTrace(k1.value, [m1.value]))
const basic2 = computed(() => basicCbcMacTrace(k1.value, [m2.value]))

// 针对 Basic CBC-MAC 的经典变长伪造：
// 查询 m1 得 t1 = F(m1)，查询 m2 得 t2 = F(m2)，构造 2 块消息 m* = m1 || (m2 ⊕ t1)
// 其 Basic CBC-MAC 为 F(F(m1) ⊕ (m2 ⊕ t1)) = F(t1 ⊕ m2 ⊕ t1) = F(m2) = t2！
const forgedBasicBlocks = computed(() => [m1.value, (m2.value ^ basic1.value.tag) & 0xffff])
const forgedBasicTrace = computed(() => basicCbcMacTrace(k1.value, forgedBasicBlocks.value))

// 针对“末尾追加长度 m || |m|”的不安全变体的经典攻击：
// 设 |1块| = 0x0001, |3块| = 0x0003
// 查询 1 块消息 m1（实际送入 Basic CBC-MAC 的是 [m1, 0x0001]）得 t1
// 查询 1 块消息 m2（实际送入的是 [m2, 0x0001]）得 t2
// 构造 3 块消息 m* = [m1, 0x0001, m2 ⊕ t1]，追加长度 0x0003 后送入 [m1, 0x0001, m2 ⊕ t1, 0x0003]
// 注意若想让末尾也是 0x0001，教材给出更直接的做法：查询两段等长消息或拼接不同长度：
// 最简演示：对 m1(1块) 得 t1 = CBC([m1, 1])；对 [m1, 1, x](3块) 需要知道 [x ⊕ t1, 3]，
// 经典构造（Katz-Lindell 习题 4.9）：
// 查询 1 块 m1 得 t1 = CBC([m1, 1])；查询 1 块 m2 得 t2 = CBC([m2, 1])；
// 再查询 2 块 [m1, 0x0001]（实际 CBC([m1, 1, 2])）——不对，要让两段长度相同！
// 最直观的 3 查询经典攻击（适用于末尾加 |m|）：
// 查询 M1 = [m1] (1块) -> t1 = CBC([m1, 1])
// 查询 M2 = [m2] (1块) -> t2 = CBC([m2, 1])
// 查询 M3 = [m1, 1, m1⊕t1] (3块) -> t3 = CBC([m1, 1, m1⊕t1, 3])
// 则伪造 M* = [m2, 1, m1⊕t2] (3块)：
// CBC([m2, 1]) = t2 -> 下块输入 t2 ⊕ (m1 ⊕ t2) = m1 -> 再下一块 3 -> 与 M3 走入完全相同的后半链！故 tag(M*) = t3！
const appendAttack = computed(() => {
  const t1 = basicCbcMacTrace(k1.value, [m1.value, 1]).tag
  const t2 = basicCbcMacTrace(k1.value, [m2.value, 1]).tag
  const q3Blocks = [m1.value, 1, (m1.value ^ t1) & 0xffff]
  const t3 = basicCbcMacTrace(k1.value, [...q3Blocks, 3]).tag
  const forgeBlocks = [m2.value, 1, (m1.value ^ t2) & 0xffff]
  const forgeTrace = basicCbcMacTrace(k1.value, [...forgeBlocks, 3])
  return { t1, t2, q3Blocks, t3, forgeBlocks, forgeTrace }
})

// 安全变体 1：前缀加长度 |m| || m
const prependCheck = computed(() => {
  const t1 = lengthPrependedCbcMac(k1.value, [m1.value]).tag
  const t2 = lengthPrependedCbcMac(k1.value, [m2.value]).tag
  // 敌手照搬变长伪造 m* = [m1, m2 ⊕ t1]，试图声称标签为 t2
  const attemptBlocks = [m1.value, (m2.value ^ t1) & 0xffff]
  const realRes = lengthPrependedCbcMac(k1.value, attemptBlocks)
  return { t1, t2, attemptBlocks, realRes, forgedOk: realRes.tag === t2 }
})

// 安全变体 2：两密钥 F_{k2}(CBC_{k1}(m))
const twoKeyCheck = computed(() => {
  const r1 = twoKeyCbcMac(k1.value, k2.value, [m1.value])
  const r2 = twoKeyCbcMac(k1.value, k2.value, [m2.value])
  // 敌手拿不到内部 t1，只能用公开的外部标签 t̂1 构造 [m1, m2 ⊕ t̂1]
  const attemptBlocks = [m1.value, (m2.value ^ r1.tag) & 0xffff]
  const realRes = twoKeyCbcMac(k1.value, k2.value, attemptBlocks)
  return { r1, r2, attemptBlocks, realRes, forgedOk: realRes.tag === r2.tag }
})

function rerollKeys() {
  k1.value = randInt(30) ^ 0x11223344
  k2.value = randInt(30) ^ 0x55667788
}
</script>

<template>
  <Widget title="CBC-MAC 变长伪造与安全变体实验台">
    <p class="widget-note">
      Basic CBC-MAC 对<b>固定长度</b>消息是安全的（定理 4.12），但一旦允许不同长度消息混用，立刻就能被拼接伪造。切换下方四种变体，亲眼验证“末尾加长度为什么错、开头加长度与双密钥为什么对”。
    </p>
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: variant === 'basic' }" @click="variant = 'basic'">Basic CBC-MAC（变长✗）</button>
        <button :class="{ on: variant === 'append-len' }" @click="variant = 'append-len'">末尾加 |m|（不安全✗）</button>
        <button :class="{ on: variant === 'prepend-len' }" @click="variant = 'prepend-len'">变体 1：开头加 |m|（安全✓）</button>
        <button :class="{ on: variant === 'two-key' }" @click="variant = 'two-key'">变体 2：双密钥 F<sub>k₂</sub>（安全✓）</button>
      </div>
    </div>
    <div class="ctrl">
      <label>块 m₁ (16位 hex) <input v-model="m1Hex" type="text" size="5" maxlength="4" /></label>
      <label>块 m₂ (16位 hex) <input v-model="m2Hex" type="text" size="5" maxlength="4" /></label>
      <button class="btn" @click="rerollKeys">🎲 换一把密钥</button>
    </div>

    <!-- 1. Basic CBC-MAC 变长攻击 -->
    <template v-if="variant === 'basic'">
      <svg viewBox="0 0 680 185" style="width:100%;height:auto;display:block;margin:8px 0">
        <defs>
          <marker id="l07cbc-arr" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 z" style="fill:var(--ink-3)" />
          </marker>
        </defs>
        <!-- 第一块 -->
        <text x="125" y="20" text-anchor="middle" font-size="12" style="fill:var(--ink-2)">第 1 块：m₁ = {{ hex(m1) }}</text>
        <line x1="125" y1="26" x2="125" y2="54" style="stroke:var(--ink-3);stroke-width:1.4" marker-end="url(#l07cbc-arr)" />
        <rect x="65" y="56" width="120" height="48" rx="8" style="fill:var(--prin-bg);stroke:var(--prin);stroke-width:1.6" />
        <text x="125" y="77" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--prin)">F_k(m₁)</text>
        <text x="125" y="95" text-anchor="middle" font-size="11.5" style="fill:var(--ink)">= t₁ = {{ hex(basic1.tag) }}</text>

        <!-- 连线到异或 -->
        <path d="M125,104 L125,130 L270,130 L270,40 L370,40" fill="none" style="stroke:var(--accent);stroke-width:1.8" marker-end="url(#l07cbc-arr)" />
        <text x="205" y="123" text-anchor="middle" font-size="11" style="fill:var(--accent)">t₁ = {{ hex(basic1.tag) }}</text>

        <!-- 第二块输入 -->
        <text x="415" y="16" text-anchor="middle" font-size="12" style="fill:var(--warn)">伪造第 2 块：m₂ ⊕ t₁ = {{ hex(forgedBasicBlocks[1]) }}</text>
        <line x1="415" y1="22" x2="415" y2="29" style="stroke:var(--warn);stroke-width:1.4" />
        <circle cx="415" cy="40" r="11" style="fill:var(--accent-soft);stroke:var(--accent);stroke-width:1.5" />
        <text x="415" y="44" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--accent)">⊕</text>
        <line x1="415" y1="51" x2="415" y2="66" style="stroke:var(--accent);stroke-width:1.5" marker-end="url(#l07cbc-arr)" />
        <text x="436" y="45" text-anchor="start" font-size="11.5" style="fill:var(--accent)">抵消！t₁ ⊕ (m₂ ⊕ t₁)</text>
        <text x="436" y="61" text-anchor="start" font-size="11.5" font-weight="600" style="fill:var(--accent)">= m₂ = {{ hex(forgedBasicTrace.xorIn[1]) }}</text>

        <rect x="355" y="68" width="120" height="48" rx="8" style="fill:var(--warn-bg);stroke:var(--warn);stroke-width:1.6" />
        <text x="415" y="89" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--warn)">F_k(m₂)</text>
        <text x="415" y="107" text-anchor="middle" font-size="11.5" style="fill:var(--ink)">= {{ hex(forgedBasicTrace.tag) }}</text>

        <line x1="415" y1="116" x2="415" y2="146" style="stroke:var(--warn);stroke-width:1.6" marker-end="url(#l07cbc-arr)" />
        <text x="415" y="166" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--warn)">
          输出标签 {{ hex(forgedBasicTrace.tag) }} === 已知 t₂ ({{ hex(basic2.tag) }}) ！伪造成功
        </text>
      </svg>
      <div class="out prose">
        步骤：① 查 1 块消息 <code>[{{ hex(m1) }}]</code> 得 <code>t₁ = {{ hex(basic1.tag) }}</code>；② 查 1 块消息 <code>[{{ hex(m2) }}]</code> 得 <code>t₂ = {{ hex(basic2.tag) }}</code>；
        ③ 构造 2 块新消息 <code>m* = [{{ hex(forgedBasicBlocks[0]) }}, {{ hex(forgedBasicBlocks[1]) }}]</code>，其真实标签恰好等于 <code>{{ hex(forgedBasicTrace.tag) }} = t₂</code>！
        <span class="bad-c"><b>（若 m₁ = m₂，只需查 1 次即可伪造 m₁ ‖ (m₁ ⊕ t₁)！）</b></span>
      </div>
    </template>

    <!-- 2. 末尾追加 |m|（不安全） -->
    <template v-else-if="variant === 'append-len'">
      <div class="out prose">
        <p style="margin:0 0 6px"><b>为什么“把长度 |m| 拼在末尾”依然不安全？（3 次查询伪造第 4 条）</b></p>
        <ol style="margin:0;padding-left:1.3em">
          <li>查 1 块消息 <code>M₁ = [{{ hex(m1) }}]</code>（实际算 <code>[{{ hex(m1) }}, 0001]</code>）→ 得 <code>t₁ = {{ hex(appendAttack.t1) }}</code></li>
          <li>查 1 块消息 <code>M₂ = [{{ hex(m2) }}]</code>（实际算 <code>[{{ hex(m2) }}, 0001]</code>）→ 得 <code>t₂ = {{ hex(appendAttack.t2) }}</code></li>
          <li>查 3 块消息 <code>M₃ = [{{ hex(m1) }}, 0001, {{ hex(appendAttack.q3Blocks[2]) }}]</code>（末尾自动拼 <code>0003</code>）→ 得 <code>t₃ = {{ hex(appendAttack.t3) }}</code></li>
          <li>
            <b>伪造 3 块新消息</b> <code>M* = [{{ hex(m2) }}, 0001, {{ hex(appendAttack.forgeBlocks[2]) }}]</code>：
            前两块算出 <code>t₂</code>，与第 3 块 <code>m₁ ⊕ t₂</code> 异或后抵消为 <code>m₁</code>，再拼上末尾的 <code>0003</code>，与 <code>M₃</code> 的后半条链完全重合！
          </li>
        </ol>
        <p style="margin:8px 0 0">
          验证 <code>M*</code> 的真实标签 = <code>{{ hex(appendAttack.forgeTrace.tag) }}</code>，与 <code>t₃ = {{ hex(appendAttack.t3) }}</code>
          <b class="bad-c">完全相等 → 伪造成功！</b>（根源：在末尾才加入长度，前面的状态碰撞已经无法挽回。）
        </p>
      </div>
    </template>

    <!-- 3. 开头加 |m|（安全变体 1） -->
    <template v-else-if="variant === 'prepend-len'">
      <div class="out prose">
        <p style="margin:0 0 6px"><b>变体 1：先把长度 |m| 作为第 0 块送进 F<sub>k</sub>，再处理 m₁, …, mₗ</b></p>
        <ul style="margin:0;padding-left:1.3em">
          <li>查 1 块 <code>[{{ hex(m1) }}]</code> → 实际链路输入 <code>[0001, {{ hex(m1) }}]</code>，得 <code>t₁ = {{ hex(prependCheck.t1) }}</code></li>
          <li>查 1 块 <code>[{{ hex(m2) }}]</code> → 实际链路输入 <code>[0001, {{ hex(m2) }}]</code>，得 <code>t₂ = {{ hex(prependCheck.t2) }}</code></li>
          <li>
            敌手照搬拼接尝试伪造 2 块 <code>m* = [{{ hex(prependCheck.attemptBlocks[0]) }}, {{ hex(prependCheck.attemptBlocks[1]) }}]</code>：
            验证器会先在最前面放 <code>0002</code>（而非 <code>0001</code>），整条链从第一块 F<sub>k</sub>(0002) 就彻底分岔！
          </li>
        </ul>
        <p style="margin:8px 0 0">
          敌手声称标签 <code>{{ hex(prependCheck.t2) }}</code>，验证器算出的真实标签 <code>{{ hex(prependCheck.realRes.tag) }}</code> →
          <b :class="prependCheck.forgedOk ? 'bad-c' : 'ok-c'">{{ prependCheck.forgedOk ? '意外碰撞' : '验证拒绝（Vrfy = 0）！前缀长度彻底破坏了前缀扩展攻击。' }}</b>
        </p>
      </div>
    </template>

    <!-- 4. 双密钥（安全变体 2） -->
    <template v-else>
      <div class="out prose">
        <p style="margin:0 0 6px"><b>变体 2：两把独立密钥 (k₁, k₂) — 先算内部标签 t = CBC<sub>k₁</sub>(m)，再输出 t̂ = F<sub>k₂</sub>(t)</b></p>
        <ul style="margin:0;padding-left:1.3em">
          <li>查 1 块 <code>[{{ hex(m1) }}]</code> → 内部状态 <code>t₁ = {{ hex(twoKeyCheck.r1.innerTag) }}</code>（保密！），对外仅输出 <code>t̂₁ = F<sub>k₂</sub>(t₁) = {{ hex(twoKeyCheck.r1.tag) }}</code></li>
          <li>查 1 块 <code>[{{ hex(m2) }}]</code> → 内部状态 <code>t₂ = {{ hex(twoKeyCheck.r2.innerTag) }}</code>（保密！），对外仅输出 <code>t̂₂ = F<sub>k₂</sub>(t₂) = {{ hex(twoKeyCheck.r2.tag) }}</code></li>
          <li>
            敌手看不到真正的内部状态 <code>t₁</code>，只能拿外层 <code>t̂₁</code> 去拼 <code>[{{ hex(twoKeyCheck.attemptBlocks[0]) }}, {{ hex(twoKeyCheck.attemptBlocks[1]) }}]</code>，内部根本无法抵消！
          </li>
        </ul>
        <p style="margin:8px 0 0">
          敌手声称标签 <code>{{ hex(twoKeyCheck.r2.tag) }}</code>，验证器算出真实标签 <code>{{ hex(twoKeyCheck.realRes.tag) }}</code> →
          <b v-if="twoKeyCheck.forgedOk" class="bad-c">意外碰撞</b>
          <b v-else class="ok-c">验证拒绝（Vrfy = 0）！外层 F<sub>k₂</sub> 封住了内部链路状态。</b>
        </p>
      </div>
    </template>

    <p class="widget-note" style="margin:8px 0 0">
      对比记忆：<b>变体 1（开头加 |m|）</b>只需 1 把密钥，但发消息前必须先知道总长度；<b>变体 2（双密钥）</b>支持流式边读边算，无需提前知道长度（实际标准 CMAC / OMAC 在此思想上进一步导出子密钥）。
    </p>
  </Widget>
</template>
