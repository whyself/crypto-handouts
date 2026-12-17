<script setup lang="ts">
import { ref, computed } from 'vue'
import { modPowNum, toHex } from '../lib/l12'

// 双模式：1) 确定性公钥加密的 CPA 必胜攻击（定理 11.4） 2) 固定长度 CCA 逐块拼接遭重排击破（P36-38）
const tab = ref<'det' | 'reorder'>('det')

// ===== Tab 1: 确定性 vs 概率化公钥加密 =====
const detMode = ref<'det' | 'rand'>('det')
const pkN = 391 // 17 * 23
const pkE = 3
const m0 = ref(104)
const m1 = ref(158)
const secretB = ref<0 | 1>(1)
const chalSalt = ref(0x2a) // 随机化模式下的临时随机数 r
const phase = ref<'setup' | 'challenged' | 'done'>('setup')
const localEnc0 = ref<string | null>(null)
const localEnc1 = ref<string | null>(null)
const guess = ref<0 | 1 | null>(null)
const roundSeed = ref(1)

function detEncrypt(m: number): number {
  return modPowNum(m, pkE, pkN)
}

function randEncrypt(m: number, r: number): { r: number; c: number } {
  // 简化随机化公钥加密示意（类似 El Gamal / Padded RSA）：密文随新鲜随机数 r 变化
  const c1 = modPowNum(7, r, pkN)
  const mask = modPowNum(19, r, pkN)
  const c2 = (m * mask) % pkN
  return { r, c: (c1 << 10) | c2 }
}

const challengeDisplay = computed(() => {
  const mb = secretB.value === 0 ? m0.value : m1.value
  if (detMode.value === 'det') {
    const c = detEncrypt(mb)
    return { raw: String(c), text: `c* = ${c}` }
  }
  const out = randEncrypt(mb, chalSalt.value)
  return {
    raw: `${out.r}:${out.c}`,
    text: `c* = ⟨${out.c >>> 10}, ${out.c & 0x3ff}⟩（内部随机盐 r = ${out.r}，对敌手保密）`
  }
})

function startDetChallenge() {
  phase.value = 'challenged'
  localEnc0.value = null
  localEnc1.value = null
  guess.value = null
}

function selfEncrypt(which: 0 | 1) {
  const m = which === 0 ? m0.value : m1.value
  roundSeed.value += 1
  if (detMode.value === 'det') {
    const c = detEncrypt(m)
    const msg = `Enc_pk(m${which}) = ${m}³ mod ${pkN} = ${c}`
    if (which === 0) localEnc0.value = msg
    else localEnc1.value = msg
  } else {
    const freshR = ((roundSeed.value * 37 + which * 13 + 5) % 89) + 3
    const out = randEncrypt(m, freshR)
    const msg = `用新鲜随机数 r' = ${freshR} 算得 Enc_pk(m${which}) = ⟨${out.c >>> 10}, ${out.c & 0x3ff}⟩`
    if (which === 0) localEnc0.value = msg
    else localEnc1.value = msg
  }
}

function submitDetGuess(g: 0 | 1) {
  guess.value = g
  phase.value = 'done'
}

function resetDet(newMode?: 'det' | 'rand') {
  if (newMode) detMode.value = newMode
  roundSeed.value += 1
  secretB.value = (roundSeed.value % 2) as 0 | 1
  chalSalt.value = ((roundSeed.value * 29 + 11) % 79) + 4
  phase.value = 'setup'
  localEnc0.value = null
  localEnc1.value = null
  guess.value = null
}

// ===== Tab 2: 固定长度 CCA 逐块拼接为何不 CCA 安全 =====
const blkM0A = ref('ALIC')
const blkM0B = ref('1000')
const blkM1A = ref('BOBS')
const blkM1B = ref('9999')
const reorderB = ref<0 | 1>(0)
const reorderPhase = ref<'setup' | 'challenged' | 'done'>('setup')
const reorderOracleOut = ref<{ blocked?: boolean; text: string } | null>(null)
const reorderGuess = ref<0 | 1 | null>(null)
const reorderRound = ref(1)

function toyBlockTag(s: string, salt: number): string {
  let h = (0x811c9dc5 ^ salt) >>> 0
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return toHex(h, 8)
}

const reorderChallenge = computed(() => {
  const a = reorderB.value === 0 ? blkM0A.value : blkM1A.value
  const b = reorderB.value === 0 ? blkM0B.value : blkM1B.value
  return {
    c1: `C_${toyBlockTag(a, reorderRound.value * 17 + 1)}`,
    c2: `C_${toyBlockTag(b, reorderRound.value * 31 + 7)}`,
    p1: a,
    p2: b
  }
})

function startReorder() {
  reorderPhase.value = 'challenged'
  reorderOracleOut.value = null
  reorderGuess.value = null
}

function queryReorder(kind: 'same' | 'swap' | 'dup') {
  const ch = reorderChallenge.value
  if (kind === 'same') {
    reorderOracleOut.value = {
      blocked: true,
      text: '⛔ 规则禁止：不能把原封不动的挑战密文 c* = (c₁, c₂) 提交给解密预言机 Dec_sk(·)！'
    }
    return
  }
  if (kind === 'swap') {
    reorderOracleOut.value = {
      text: `✅ 提交新密文 c′ = (c₂, c₁) ≠ c*！预言机逐块解密返回 m′ = Dec_sk(c₂) ‖ Dec_sk(c₁) = "${ch.p2}" ‖ "${ch.p1}" → 倒回顺序立刻读出原明文 ("${ch.p1}", "${ch.p2}")！`
    }
    return
  }
  reorderOracleOut.value = {
    text: `✅ 提交新密文 c′ = (c₁, c₁) ≠ c*！预言机返回 "${ch.p1}" ‖ "${ch.p1}" → 直接读出挑战明文第一块 "${ch.p1}"，立刻区分 m₀ 与 m₁！`
  }
}

function submitReorderGuess(g: 0 | 1) {
  reorderGuess.value = g
  reorderPhase.value = 'done'
}

function resetReorder() {
  reorderRound.value += 1
  reorderB.value = (reorderRound.value % 2) as 0 | 1
  reorderPhase.value = 'setup'
  reorderOracleOut.value = null
  reorderGuess.value = null
}
</script>

<template>
  <Widget title="公钥安全游戏实验台：确定性必破 CPA 与逐块拼接必破 CCA">
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: tab === 'det' }" @click="tab = 'det'">实验 1：确定性加密为何不可能 CPA 安全</button>
        <button :class="{ on: tab === 'reorder' }" @click="tab = 'reorder'">实验 2：逐块拼接为何破坏 CCA 安全</button>
      </div>
    </div>

    <!-- Tab 1 -->
    <div v-if="tab === 'det'">
      <p class="widget-note">
        在公钥加密中，敌手天然持有公钥 <code>pk</code> 和公开算法 <code>Enc</code>，随时可以自己加密任何消息（这正是 <b>EAV 安全 ⇔ CPA 安全</b> 的原因）。若 <code>Enc</code> 是确定性的，敌手只需自己算一遍 <code>Enc<sub>pk</sub>(m₀)</code> 与 <code>Enc<sub>pk</sub>(m₁)</code> 就能 100% 赢下实验！
      </p>
      <div class="ctrl">
        <div class="seg">
          <button :class="{ on: detMode === 'det' }" @click="resetDet('det')">确定性加密（如教科书 RSA）</button>
          <button :class="{ on: detMode === 'rand' }" @click="resetDet('rand')">随机化加密（引入新鲜随机数）</button>
        </div>
        <button class="btn" @click="resetDet()">↺ 重开一轮</button>
      </div>

      <div class="ctrl">
        <label>候选明文 m₀（∈ ℤ*<sub>391</sub>）
          <input v-model.number="m0" type="number" min="2" max="389" :disabled="phase !== 'setup'" style="width:82px">
        </label>
        <label>候选明文 m₁（∈ ℤ*<sub>391</sub>）
          <input v-model.number="m1" type="number" min="2" max="389" :disabled="phase !== 'setup'" style="width:82px">
        </label>
        <button class="btn primary" :disabled="phase !== 'setup' || m0 === m1" @click="startDetChallenge">
          ① 发送 (m₀, m₁) 获取挑战密文 c*
        </button>
      </div>

      <template v-if="phase !== 'setup'">
        <div class="out" style="margin-bottom:10px">
          <span class="lbl">挑战者随机抛硬币 b ∈ {0, 1} 后返回挑战密文（公钥 pk = ⟨391, 3⟩ 已公开）</span>
          {{ challengeDisplay.text }}
        </div>

        <div class="ctrl">
          <button class="btn primary" @click="selfEncrypt(0)">② 敌手本地调用 Enc_pk(m₀)</button>
          <button class="btn primary" @click="selfEncrypt(1)">② 敌手本地调用 Enc_pk(m₁)</button>
        </div>

        <div v-if="localEnc0 || localEnc1" class="out prose" style="margin-bottom:10px">
          <div v-if="localEnc0">• {{ localEnc0 }}</div>
          <div v-if="localEnc1">• {{ localEnc1 }}</div>
          <div style="margin-top:4px;font-size:13px" :class="detMode === 'det' ? 'bad-c' : 'ok-c'">
            {{ detMode === 'det'
              ? '比对结果：直接和 c* 逐字相等的那一个就是真实明文 m_b！胜率 = 100%。'
              : '比对结果：每次加密都使用独立随机数 r′，即使加密同一条消息密文也完全不同，直接比对彻底失效！' }}
          </div>
        </div>

        <div v-if="phase === 'challenged'" class="ctrl">
          <span style="font-size:13.5px">③ 提交猜测：</span>
          <button class="btn" @click="submitDetGuess(0)">猜 b′ = 0（m₀ = {{ m0 }}）</button>
          <button class="btn" @click="submitDetGuess(1)">猜 b′ = 1（m₁ = {{ m1 }}）</button>
        </div>

        <div v-if="phase === 'done'" class="out prose">
          真实秘密比特 <b>b = {{ secretB }}</b>（m<sub>b</sub> = {{ secretB === 0 ? m0 : m1 }}），你的猜测 <b>b′ = {{ guess }}</b> →
          <b :class="guess === secretB ? 'ok-c' : 'bad-c'">
            {{ guess === secretB ? '猜中！PubK^eav 输出 1' : '猜错！PubK^eav 输出 0' }}
          </b>
        </div>
      </template>
    </div>

    <!-- Tab 2 -->
    <div v-else>
      <p class="widget-note">
        声明 11.7 证明了把 CPA 安全的定长方案逐块拼接 <code>Enc′(m₁‖m₂) = (Enc(m₁), Enc(m₂))</code> 仍是 CPA 安全的；但对 <b>CCA 安全</b>却彻底失败！因为每块独立加密，敌手可把挑战密文的块<b>重排或复制</b>成新密文送进解密预言机。
      </p>
      <div class="ctrl">
        <label>m₀ = (块 1, 块 2)
          <input v-model="blkM0A" type="text" size="5" maxlength="4" :disabled="reorderPhase !== 'setup'">
          <input v-model="blkM0B" type="text" size="5" maxlength="4" :disabled="reorderPhase !== 'setup'">
        </label>
        <label>m₁ = (块 1, 块 2)
          <input v-model="blkM1A" type="text" size="5" maxlength="4" :disabled="reorderPhase !== 'setup'">
          <input v-model="blkM1B" type="text" size="5" maxlength="4" :disabled="reorderPhase !== 'setup'">
        </label>
        <button class="btn primary" :disabled="reorderPhase !== 'setup'" @click="startReorder">① 获取两块挑战密文</button>
        <button class="btn" @click="resetReorder">↺ 重开</button>
      </div>

      <template v-if="reorderPhase !== 'setup'">
        <div class="out" style="margin-bottom:10px">
          <span class="lbl">挑战密文 c* = (c₁, c₂) = (Enc_pk(m_{b,1}), Enc_pk(m_{b,2}))</span>
          c₁ = {{ reorderChallenge.c1 }} &nbsp;|&nbsp; c₂ = {{ reorderChallenge.c2 }}
        </div>

        <div class="ctrl">
          <button class="btn" @click="queryReorder('same')">问 Dec(c₁, c₂)</button>
          <button class="btn primary" @click="queryReorder('swap')">② 块重排：问 Dec(c₂, c₁)</button>
          <button class="btn primary" @click="queryReorder('dup')">② 块复制：问 Dec(c₁, c₁)</button>
        </div>

        <div v-if="reorderOracleOut" class="out prose" style="margin-bottom:10px">
          <span :class="reorderOracleOut.blocked ? 'ok-c' : 'bad-c'">{{ reorderOracleOut.text }}</span>
        </div>

        <div v-if="reorderPhase === 'challenged'" class="ctrl">
          <span style="font-size:13.5px">③ 提交猜测：</span>
          <button class="btn" @click="submitReorderGuess(0)">猜 b′ = 0（{{ blkM0A }}‖{{ blkM0B }}）</button>
          <button class="btn" @click="submitReorderGuess(1)">猜 b′ = 1（{{ blkM1A }}‖{{ blkM1B }}）</button>
        </div>

        <div v-if="reorderPhase === 'done'" class="out prose">
          真实秘密比特 <b>b = {{ reorderB }}</b>，你猜 <b>b′ = {{ reorderGuess }}</b> →
          <b :class="reorderGuess === reorderB ? 'ok-c' : 'bad-c'">
            {{ reorderGuess === reorderB ? 'CCA 攻击成功！实验输出 1' : '猜错，实验输出 0' }}
          </b>
        </div>
      </template>
    </div>
  </Widget>
</template>

<style scoped>
.btn:disabled { opacity: .45; cursor: not-allowed; }
.ctrl input[type=number] {
  font: 14px var(--vp-font-family-mono); color: var(--ink); background: var(--vp-c-bg);
  border: 1px solid var(--line); border-radius: 8px; padding: 5px 8px;
}
</style>
