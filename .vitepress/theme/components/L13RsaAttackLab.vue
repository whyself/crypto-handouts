<script setup lang="ts">
import { ref, computed } from 'vue'
import { modPow, modInv, gcd, hashToZnStar } from '../lib/l13'

interface RsaPreset {
  label: string
  p: number
  q: number
  N: number
  phi: number
  e: number
  d: number
}

const PRESETS: RsaPreset[] = [
  { label: 'p=17, q=19 (N=323, e=5)', p: 17, q: 19, N: 323, phi: 288, e: 5, d: 173 },
  { label: 'p=23, q=29 (N=667, e=5)', p: 23, q: 29, N: 667, phi: 616, e: 5, d: 493 },
  { label: 'p=31, q=37 (N=1147, e=7)', p: 31, q: 37, N: 1147, phi: 1080, e: 7, d: 463 }
]

const presetIdx = ref(0)
const tab = ref<'nomsg' | 'mult' | 'fdh'>('nomsg')

const rsa = computed(() => PRESETS[presetIdx.value])

// Tab 1: 无消息攻击
const sigmaHat = ref(42)
const safeSigmaHat = computed(() => {
  let s = ((Math.floor(sigmaHat.value) % rsa.value.N) + rsa.value.N) % rsa.value.N
  if (s < 2 || gcd(s, rsa.value.N) !== 1) s = 3
  return s
})
const forgedM = computed(() => modPow(safeSigmaHat.value, rsa.value.e, rsa.value.N))
const noMsgVerify = computed(() => modPow(safeSigmaHat.value, rsa.value.e, rsa.value.N) === forgedM.value)

// Tab 2: 任意消息乘法伪造
const targetM = ref(100)
const factorM1 = ref(13)

const safeTargetM = computed(() => {
  let m = ((Math.floor(targetM.value) % rsa.value.N) + rsa.value.N) % rsa.value.N
  if (m < 2 || gcd(m, rsa.value.N) !== 1) m = 10
  return m
})

const safeM1 = computed(() => {
  let m1 = ((Math.floor(factorM1.value) % rsa.value.N) + rsa.value.N) % rsa.value.N
  while (m1 < 2 || m1 === safeTargetM.value || gcd(m1, rsa.value.N) !== 1) {
    m1 = (m1 + 1) % rsa.value.N
    if (m1 < 2) m1 = 2
  }
  return m1
})

const m2 = computed(() => {
  const inv = modInv(safeM1.value, rsa.value.N)!
  return (safeTargetM.value * inv) % rsa.value.N
})

const sig1 = computed(() => modPow(safeM1.value, rsa.value.d, rsa.value.N))
const sig2 = computed(() => modPow(m2.value, rsa.value.d, rsa.value.N))
const forgedSig = computed(() => (sig1.value * sig2.value) % rsa.value.N)
const multVerifyVal = computed(() => modPow(forgedSig.value, rsa.value.e, rsa.value.N))
const multOk = computed(
  () => multVerifyVal.value === safeTargetM.value && safeM1.value !== safeTargetM.value && m2.value !== safeTargetM.value
)

// Tab 3: RSA-FDH 防御对照
const fdhHm = computed(() => hashToZnStar(String(safeTargetM.value), rsa.value.N))
const fdhHm1 = computed(() => hashToZnStar(String(safeM1.value), rsa.value.N))
const fdhHm2 = computed(() => hashToZnStar(String(m2.value), rsa.value.N))
const fdhSig1 = computed(() => modPow(fdhHm1.value, rsa.value.d, rsa.value.N))
const fdhSig2 = computed(() => modPow(fdhHm2.value, rsa.value.d, rsa.value.N))
const fdhAttemptSig = computed(() => (fdhSig1.value * fdhSig2.value) % rsa.value.N)
const fdhAttemptCheck = computed(() => modPow(fdhAttemptSig.value, rsa.value.e, rsa.value.N))
const fdhProductHash = computed(() => (fdhHm1.value * fdhHm2.value) % rsa.value.N)
</script>

<template>
  <Widget title="教科书版 RSA 签名攻防实验台：无消息伪造、乘法伪造与 RSA-FDH 防御">
    <div class="ctrl">
      <label>
        RSA 密钥组：
        <select v-model.number="presetIdx">
          <option v-for="(item, idx) in PRESETS" :key="item.label" :value="idx">{{ item.label }}</option>
        </select>
      </label>
      <div class="seg">
        <button :class="{ on: tab === 'nomsg' }" @click="tab = 'nomsg'">① 无消息伪造</button>
        <button :class="{ on: tab === 'mult' }" @click="tab = 'mult'">② 任意消息乘法伪造</button>
        <button :class="{ on: tab === 'fdh' }" @click="tab = 'fdh'">③ RSA-FDH 防御对比</button>
      </div>
    </div>

    <div class="stats">
      <div class="stat"><b>N = {{ rsa.N }}</b><span>模数 ({{ rsa.p }} × {{ rsa.q }})</span></div>
      <div class="stat"><b>e = {{ rsa.e }}</b><span>公钥指数 pk</span></div>
      <div class="stat"><b>d = {{ rsa.d }}</b><span>私钥指数 sk（仅签名者知）</span></div>
    </div>

    <!-- Tab 1: No-message attack -->
    <template v-if="tab === 'nomsg'">
      <p class="widget-note">
        敌手完全不调用签名预言机（查询集合 Q = ∅），仅凭公钥 (N, e) 任选一个签名字 σ̂ ∈ ℤ*<sub>N</sub>，倒推消息 m̂ = σ̂<sup>e</sup> mod N：
      </p>
      <div class="ctrl">
        <label>
          敌手任选 σ̂：
          <input v-model.number="sigmaHat" type="range" :min="2" :max="rsa.N - 2" />
          <code>{{ safeSigmaHat }}</code>
        </label>
      </div>
      <div class="out">
        <span class="lbl">① 敌手反向计算消息：</span>
        m̂ := {{ safeSigmaHat }}<sup>{{ rsa.e }}</sup> mod {{ rsa.N }} = <b>{{ forgedM }}</b>
      </div>
      <div class="out" style="margin-top:8px">
        <span class="lbl">② 验签算法检查 Vrfy(pk, m̂, σ̂)：</span>
        [σ̂<sup>e</sup> mod N] = [{{ safeSigmaHat }}<sup>{{ rsa.e }}</sup> mod {{ rsa.N }}] = {{ forgedM }} = m̂  ⇒
        <b :class="noMsgVerify ? 'bad-c' : 'ok-c'">
          {{ noMsgVerify ? '验签返回 1 —— 零次查询存在性伪造成功！' : '失败' }}
        </b>
      </div>
      <p class="widget-note" style="margin-top:10px;margin-bottom:0">
        <b>病根</b>：验签函数 σ ↦ σ<sup>e</sup> mod N 极易计算，敌手可以从合法签名直接倒推出对应的消息 m̂（易求逆性）。
      </p>
    </template>

    <!-- Tab 2: Multiplicative attack -->
    <template v-else-if="tab === 'mult'">
      <p class="widget-note">
        即使敌手必须对<b>指定目标消息 m</b> 伪造签名，只需把 m 拆成两个不同消息的乘积 m ≡ m₁ · m₂ (mod N)，向预言机分别查询 m₁, m₂ 的签名，再相乘即可！
      </p>
      <div class="ctrl">
        <label>
          指定目标消息 m：
          <input v-model.number="targetM" type="range" :min="2" :max="rsa.N - 2" />
          <code>{{ safeTargetM }}</code>
        </label>
        <label>
          任选因子 m₁：
          <input v-model.number="factorM1" type="range" :min="2" :max="rsa.N - 2" />
          <code>{{ safeM1 }}</code>
        </label>
      </div>
      <table class="mini-table" style="margin-top:8px">
        <thead>
          <tr>
            <th>攻击步骤</th>
            <th>公式</th>
            <th>当前计算结果</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>1. 构造拆分</td>
            <td>m₂ := m · m₁⁻¹ mod N</td>
            <td>m₁ = {{ safeM1 }}，m₂ = {{ m2 }}（验证 {{ safeM1 }} × {{ m2 }} ≡ {{ (safeM1 * m2) % rsa.N }} mod {{ rsa.N }}）</td>
          </tr>
          <tr>
            <td>2. 查询预言机 Q = {m₁, m₂}</td>
            <td>σ₁ = m₁ᵈ, σ₂ = m₂ᵈ mod N</td>
            <td>σ₁ = {{ sig1 }}，σ₂ = {{ sig2 }}（注意目标 m = {{ safeTargetM }} ∉ Q）</td>
          </tr>
          <tr>
            <td>3. 乘法合成伪造签名</td>
            <td>σ := σ₁ · σ₂ mod N</td>
            <td>σ = {{ sig1 }} × {{ sig2 }} mod {{ rsa.N }} = <b>{{ forgedSig }}</b></td>
          </tr>
          <tr :class="{ best: multOk }">
            <td>4. 公钥验签</td>
            <td>σᵉ mod N ≟ m</td>
            <td>{{ forgedSig }}<sup>{{ rsa.e }}</sup> mod {{ rsa.N }} = <b>{{ multVerifyVal }}</b> {{ multOk ? '= m（伪造成功！）' : '' }}</td>
          </tr>
        </tbody>
      </table>
      <p class="widget-note" style="margin-top:10px;margin-bottom:0">
        <b>病根</b>：教科书版 RSA 签名满足乘法同态 (m₁ · m₂)ᵈ ≡ m₁ᵈ · m₂ᵈ (mod N)，具有<b>可延展性（malleability）</b>。
      </p>
    </template>

    <!-- Tab 3: RSA-FDH defense -->
    <template v-else>
      <p class="widget-note">
        RSA-FDH 在签名前引入全领域哈希 H : {0,1}* → ℤ*<sub>N</sub>，令 σ := H(m)<sup>d</sup> mod N。下面用同一组 m = {{ safeTargetM }}、m₁ = {{ safeM1 }}、m₂ = {{ m2 }} 验证两种攻击为何同时失效：
      </p>
      <table class="mini-table">
        <thead>
          <tr>
            <th>攻击尝试</th>
            <th>RSA-FDH 下的实际情况</th>
            <th>结果</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>无消息攻击：任选 σ̂ = {{ safeSigmaHat }}</td>
            <td>算出 y = σ̂ᵉ mod N = {{ forgedM }}，但要找 m̂ 使 H(m̂) = {{ forgedM }} 必须求逆单向随机预言机 H</td>
            <td><b class="ok-c">防御成功（难求逆）</b></td>
          </tr>
          <tr>
            <td>乘法攻击：合成 σ = σ₁ · σ₂</td>
            <td>
              H(m₁) = {{ fdhHm1 }}，H(m₂) = {{ fdhHm2 }} ⇒ σ₁·σ₂ 对应的验签值是
              σᵉ mod N = H(m₁)·H(m₂) mod N = <b>{{ fdhAttemptCheck }}</b>（= {{ fdhProductHash }}），
              而目标摘要 H({{ safeTargetM }}) = <b>{{ fdhHm }}</b> ≠ {{ fdhAttemptCheck }}！
            </td>
            <td><b class="ok-c">防御成功（破坏同态）</b></td>
          </tr>
        </tbody>
      </table>
      <p class="widget-note" style="margin-top:10px;margin-bottom:0">
        <b>结论</b>：当 H 被建模为满射到 ℤ*<sub>N</sub> 的<b>随机预言机（Random Oracle）</b>时，H 同时满足单向性、不可延展性与抗碰撞性，定理 12.7 保证 RSA-FDH 在 RSA 假设下安全。
      </p>
    </template>
  </Widget>
</template>
