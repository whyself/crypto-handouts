<script setup lang="ts">
import { ref, computed } from 'vue'
import { toyPrfInt, hex, parseHex, randInt } from '../lib/l07'

// CCA 实验 PrivK^cca：展示构造 3.30 的可延展性如何一击击破 CCA 安全，以及加入 EtM 后如何抵御
type Mode = 'cpa330' | 'etm'

const mode = ref<Mode>('cpa330')
const kE = ref(0x63e1a847)
const kM = ref(0x1f92c50b)
const b = ref<0 | 1>(1)
const rStar = ref(0x3a7c)

const m0Hex = ref('4154') // "AT"
const m1Hex = ref('4E4F') // "NO"
const maskHex = ref('0001')

const phase = ref<'setup' | 'challenged' | 'done'>('setup')
const decResult = ref<{ blocked?: boolean; failed?: boolean; mPrime?: number; recovered?: number; note: string } | null>(null)
const guess = ref<0 | 1 | null>(null)

const m0 = computed(() => parseHex(m0Hex.value, 16) ?? 0x4154)
const m1 = computed(() => parseHex(m1Hex.value, 16) ?? 0x4e4f)
const mask = computed(() => parseHex(maskHex.value, 16) ?? 0x0001)

const challenge = computed(() => {
  const mb = b.value === 0 ? m0.value : m1.value
  const pad = toyPrfInt(kE.value, rStar.value, 16)
  const c2 = (pad ^ mb) & 0xffff
  const tag = toyPrfInt(kM.value, ((rStar.value << 16) | c2) >>> 0, 16)
  return { c1: rStar.value, c2, tag }
})

const forged = computed(() => ({
  c1: challenge.value.c1,
  c2: (challenge.value.c2 ^ mask.value) & 0xffff,
  tag: challenge.value.tag
}))

function startChallenge() {
  phase.value = 'challenged'
  decResult.value = null
  guess.value = null
}

function queryDec(useOriginal: boolean) {
  if (useOriginal) {
    decResult.value = {
      blocked: true,
      note: '规则禁止！CCA 实验中敌手不能把挑战密文 c* 本身交给解密预言机 Dec_k(·)。'
    }
    return
  }
  if (mask.value === 0) {
    decResult.value = {
      blocked: true,
      note: '掩码 a = 0000 时 c′ 与 c* 完全相同，解密预言机拒绝回答！请改用非零掩码（如 0001）。'
    }
    return
  }
  if (mode.value === 'etm') {
    const expectedTag = toyPrfInt(kM.value, ((forged.value.c1 << 16) | forged.value.c2) >>> 0, 16)
    if (forged.value.tag !== expectedTag) {
      decResult.value = {
        failed: true,
        note: `EtM 解密预言机先验签：Vrfy(c′, t*) = 0（期望标签 ${hex(expectedTag)} ≠ 收到 ${hex(forged.value.tag)}）→ 直接返回 ⊥！敌手套不出任何关于 m_b 的信息。`
      }
      return
    }
  }
  const pad = toyPrfInt(kE.value, forged.value.c1, 16)
  const mPrime = (pad ^ forged.value.c2) & 0xffff
  const recovered = (mPrime ^ mask.value) & 0xffff
  decResult.value = {
    mPrime,
    recovered,
    note: `c′ ≠ c*，解密预言机合法返回 m′ = ${hex(mPrime)}。敌手算出 m′ ⊕ a = ${hex(mPrime)} ⊕ ${hex(mask.value)} = ${hex(recovered)}，立刻认出 m_b = ${recovered === m0.value ? 'm₀ (b = 0)' : 'm₁ (b = 1)'}！`
  }
}

function submitGuess(g: 0 | 1) {
  guess.value = g
  phase.value = 'done'
}

function resetRound() {
  kE.value = randInt(30) ^ 0x10293847
  kM.value = randInt(30) ^ 0x56473829
  rStar.value = randInt(16)
  b.value = Math.random() < 0.5 ? 0 : 1
  phase.value = 'setup'
  decResult.value = null
  guess.value = null
}

function switchMode(m: Mode) {
  mode.value = m
  decResult.value = null
  guess.value = null
}
</script>

<template>
  <Widget title="CCA 攻击演示：构造 3.30 的可延展性 vs EtM 防御">
    <p class="widget-note">
      构造 3.30（<code>c = ⟨r, F<sub>k</sub>(r) ⊕ m⟩</code>）是 CPA 安全的，但它是<b>可延展</b>的：修改密文第二部分会可预测地翻转明文对应位，因此面对拥有解密预言机 Dec<sub>k</sub>(·) 的 CCA 敌手一击即破。
    </p>
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: mode === 'cpa330' }" @click="switchMode('cpa330')">构造 3.30（CPA ✓ / CCA ✗）</button>
        <button :class="{ on: mode === 'etm' }" @click="switchMode('etm')">加上 EtM 认证（CCA ✓）</button>
      </div>
      <button class="btn" @click="resetRound">↺ 新一轮（重抛 b 与密钥）</button>
    </div>

    <div class="ctrl">
      <label>m₀ (hex) <input v-model="m0Hex" type="text" size="5" maxlength="4" :disabled="phase !== 'setup'" /></label>
      <label>m₁ (hex) <input v-model="m1Hex" type="text" size="5" maxlength="4" :disabled="phase !== 'setup'" /></label>
      <button class="btn primary" :disabled="phase !== 'setup'" @click="startChallenge">① 提交 (m₀, m₁) 获取挑战密文</button>
    </div>

    <template v-if="phase !== 'setup'">
      <div class="out" style="margin-bottom:10px">
        <span class="lbl">挑战密文 c* = Enc(m_b)（b 对敌手保密）</span>
        <template v-if="mode === 'cpa330'">
          c* = ⟨ c₁ = {{ hex(challenge.c1) }}, c₂ = {{ hex(challenge.c2) }} ⟩
        </template>
        <template v-else>
          ⟨ c*, t* ⟩ = ⟨ (c₁={{ hex(challenge.c1) }}, c₂={{ hex(challenge.c2) }}), t*={{ hex(challenge.tag) }} ⟩
        </template>
      </div>

      <div class="ctrl">
        <label>非零掩码 a (hex) <input v-model="maskHex" type="text" size="5" maxlength="4" /></label>
        <button class="btn" @click="queryDec(true)">直接查 Dec(c*)</button>
        <button class="btn primary" @click="queryDec(false)">② 构造 c′ = ⟨c₁, c₂ ⊕ a⟩ 并查 Dec(c′)</button>
      </div>

      <div class="out" style="margin-bottom:10px">
        <span class="lbl">篡改后的密文 c′（满足 c′ ≠ c*）</span>
        <template v-if="mode === 'cpa330'">
          c′ = ⟨ c₁ = {{ hex(forged.c1) }}, c₂ ⊕ a = {{ hex(forged.c2) }} ⟩
        </template>
        <template v-else>
          ⟨ c′, t* ⟩ = ⟨ (c₁={{ hex(forged.c1) }}, c₂⊕a={{ hex(forged.c2) }}), 原标签 t*={{ hex(forged.tag) }} ⟩
        </template>
      </div>

      <div v-if="decResult" class="out prose" style="margin-bottom:10px">
        <b :class="decResult.failed || decResult.blocked ? 'ok-c' : 'bad-c'">
          {{ decResult.blocked ? '⛔ 预言机拒绝' : decResult.failed ? '🛡️ 输出 ⊥（验签未通过）' : '💥 可延展性攻击得手！' }}
        </b>
        <div>{{ decResult.note }}</div>
      </div>

      <div v-if="phase === 'challenged'" class="ctrl">
        <span style="font-size:13.5px">③ 你的猜测：</span>
        <button class="btn" @click="submitGuess(0)">猜 b′ = 0 (m₀ = {{ hex(m0) }})</button>
        <button class="btn" @click="submitGuess(1)">猜 b′ = 1 (m₁ = {{ hex(m1) }})</button>
      </div>

      <div v-if="phase === 'done'" class="out prose">
        真实比特 <b>b = {{ b }}</b>（真实明文 {{ hex(b === 0 ? m0 : m1) }}），你猜 <b>b′ = {{ guess }}</b> →
        <b :class="guess === b ? 'ok-c' : 'bad-c'">{{ guess === b ? '猜中！实验 PrivK^cca 输出 1' : '猜错！实验输出 0' }}</b>
      </div>
    </template>
  </Widget>
</template>

<style scoped>
.btn:disabled { opacity: .45; cursor: not-allowed; }
</style>
