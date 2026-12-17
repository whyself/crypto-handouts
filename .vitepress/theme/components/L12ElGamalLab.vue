<script setup lang="ts">
import { ref, computed } from 'vue'
import { modPowNum, modInvNum, gcdNum } from '../lib/l12'

// El Gamal 加解密实验台 + 乘法可延展性 CCA 攻击
const tab = ref<'calc' | 'cca'>('calc')

interface GroupPreset {
  label: string
  p: number
  q: number
  g: number
  defX: number
  defY: number
  defM: number
  note: string
}

const PRESETS: GroupPreset[] = [
  { label: '课件例题：ℤ*₅ (p=5, q=4, g=2)', p: 5, q: 4, g: 2, defX: 3, defY: 2, defM: 3, note: '原课件 P52–56 示例（注意 q=4 非素数，仅用于小数字手算演示）' },
  { label: '经典算例：ℤ*₇ (p=7, q=6, g=3)', p: 7, q: 6, g: 3, defX: 2, defY: 1, defM: 3, note: '常考手算小群：p = 7，群阶 q = φ(7) = 6（切勿误写成 7！），生成元 g = 3' },
  { label: '素数阶子群：p=23, q=11, g=4', p: 23, q: 11, g: 4, defX: 6, defY: 5, defM: 9, note: '安全素数 p=2q+1 的二次剩余子群（阶 q=11 为素数，适合 DDH 假设）' },
  { label: '素数阶子群：p=47, q=23, g=4', p: 47, q: 23, g: 4, defX: 11, defY: 7, defM: 16, note: '安全素数 p=47 的 23 阶素数子群' }
]

const presetIdx = ref(0)
const x = ref(3)
const y = ref(2)
const m = ref(3)
const randTick = ref(1)

const grp = computed(() => PRESETS[presetIdx.value])

// 生成当前循环群 G = <g> mod p 的所有元素
const groupElems = computed(() => {
  const { p, q, g } = grp.value
  const arr: number[] = []
  let cur = 1
  for (let i = 0; i < q; i++) {
    arr.push(cur)
    cur = (cur * g) % p
  }
  return arr.sort((a, b) => a - b)
})

function selectPreset(i: number) {
  presetIdx.value = i
  const g = PRESETS[i]
  x.value = g.defX
  y.value = g.defY
  m.value = g.defM
  // 同步重置 CCA 参数
  resetCca()
}

function randomizeY() {
  randTick.value += 1
  const q = grp.value.q
  let next = ((y.value + randTick.value * 3 + 1) % (q - 1)) + 1
  if (next === y.value) next = (next % (q - 1)) + 1
  y.value = next
}

const elg = computed(() => {
  const { p, g } = grp.value
  const h = modPowNum(g, x.value, p)
  const c1 = modPowNum(g, y.value, p)
  const hy = modPowNum(h, y.value, p)
  const c2 = (hy * m.value) % p
  const c1x = modPowNum(c1, x.value, p)
  const c1xInv = modInvNum(c1x, p) ?? 1
  const mHat = (c2 * c1xInv) % p
  return { h, c1, hy, c2, c1x, c1xInv, mHat }
})

// 通用同态组合演示：由 ⟨c₁, c₂⟩ 直接构造 α · m^k 的新密文（无需私钥 x）
const homoAlpha = ref(2)
const homoPow = ref(2)
const homoRes = computed(() => {
  const { p } = grp.value
  const { c1, c2 } = elg.value
  const alpha = groupElems.value.includes(homoAlpha.value) ? homoAlpha.value : groupElems.value[1] ?? 1
  const k = homoPow.value
  const nc1 = modPowNum(c1, k, p)
  const nc2 = (alpha * modPowNum(c2, k, p)) % p
  // 验证解密
  const nc1x = modPowNum(nc1, x.value, p)
  const nc1xInv = modInvNum(nc1x, p) ?? 1
  const decM = (nc2 * nc1xInv) % p
  const expectedM = (alpha * modPowNum(m.value, k, p)) % p
  return { alpha, k, nc1, nc2, decM, expectedM }
})

// ===== Tab 2: El Gamal 可延展性与 CCA 攻击 =====
const ccaM0 = ref(4)
const ccaM1 = ref(9)
const ccaB = ref<0 | 1>(1)
const ccaAlpha = ref(2) // 任意乘子 α ∈ G\{1}
const ccaAttackKind = ref<'scale' | 'square'>('scale')
const ccaPhase = ref<'setup' | 'challenged' | 'done'>('setup')
const ccaDecLog = ref<string | null>(null)
const ccaGuess = ref<0 | 1 | null>(null)
const ccaSeed = ref(1)

// CCA 固定使用安全素数子群 p=23, q=11, g=4（11 阶群中元素均为二次剩余，m² 仍能唯一开方或乘子缩放）
const CCA_P = 23
const CCA_Q = 11
const CCA_G = 4
const CCA_ELEMS = [1, 2, 3, 4, 6, 8, 9, 12, 13, 16, 18]
const CCA_X = 7
const CCA_H = modPowNum(CCA_G, CCA_X, CCA_P) // 4^7 mod 23 = 8

const ccaY = computed(() => ((ccaSeed.value * 5 + 3) % (CCA_Q - 1)) + 1)
const ccaChal = computed(() => {
  const mb = ccaB.value === 0 ? ccaM0.value : ccaM1.value
  const c1 = modPowNum(CCA_G, ccaY.value, CCA_P)
  const c2 = (modPowNum(CCA_H, ccaY.value, CCA_P) * mb) % CCA_P
  return { c1, c2, mb }
})

const ccaForged = computed(() => {
  const { c1, c2 } = ccaChal.value
  if (ccaAttackKind.value === 'square') {
    return {
      c1p: (c1 * c1) % CCA_P,
      c2p: (c2 * c2) % CCA_P,
      formula: `c′ = ⟨c₁² mod 23, c₂² mod 23⟩ = ⟨${(c1 * c1) % CCA_P}, ${(c2 * c2) % CCA_P}⟩`
    }
  }
  const a = ccaAlpha.value
  return {
    c1p: c1,
    c2p: (a * c2) % CCA_P,
    formula: `c′ = ⟨c₁, α·c₂ mod 23⟩ = ⟨${c1}, ${(a * c2) % CCA_P}⟩（α = ${a}）`
  }
})

function startCca() {
  ccaPhase.value = 'challenged'
  ccaDecLog.value = null
  ccaGuess.value = null
}

function queryCcaOracle() {
  const { c1, c2 } = ccaChal.value
  const { c1p, c2p } = ccaForged.value
  if (c1p === c1 && c2p === c2) {
    ccaDecLog.value = '⛔ 构造出的 c′ 与原挑战密文 c* 相同，被解密预言机拒绝！请换一个非 1 的乘子 α。'
    return
  }
  // 预言机真实解密 c′
  const mask = modPowNum(c1p, CCA_X, CCA_P)
  const maskInv = modInvNum(mask, CCA_P) ?? 1
  const mPrime = (c2p * maskInv) % CCA_P

  if (ccaAttackKind.value === 'square') {
    const sq0 = (ccaM0.value * ccaM0.value) % CCA_P
    const sq1 = (ccaM1.value * ccaM1.value) % CCA_P
    const match = mPrime === sq0 && mPrime !== sq1
      ? `匹配 m₀² = ${sq0} ⇒ b = 0！`
      : mPrime === sq1 && mPrime !== sq0
        ? `匹配 m₁² = ${sq1} ⇒ b = 1！`
        : `恰逢 m₀² ≡ m₁² (mod 23)，此处在奇数阶子群中平方是双射（对任意不同元素 m₀² ≠ m₁²），请确保 m₀ ≠ m₁。`
    ccaDecLog.value = `💥 预言机合法解密 c′ 得 m′ = ${mPrime}（验证：m_b² mod 23 = ${mPrime}）。对比 m₀² = ${sq0}、m₁² = ${sq1} → ${match}`
  } else {
    const aInv = modInvNum(ccaAlpha.value, CCA_P) ?? 1
    const recovered = (mPrime * aInv) % CCA_P
    ccaDecLog.value = `💥 预言机合法解密 c′ 得 m′ = α·m_b mod 23 = ${mPrime}。敌手乘以 α⁻¹ = ${aInv} (mod 23)，算出 m_b = ${mPrime} × ${aInv} mod 23 = ${recovered} → 100% 锁定 ${recovered === ccaM0.value ? 'm₀ (b = 0)' : 'm₁ (b = 1)'}！`
  }
}

function submitCcaGuess(g: 0 | 1) {
  ccaGuess.value = g
  ccaPhase.value = 'done'
}

function resetCca() {
  ccaSeed.value += 1
  ccaB.value = (ccaSeed.value % 2) as 0 | 1
  ccaPhase.value = 'setup'
  ccaDecLog.value = null
  ccaGuess.value = null
}
</script>

<template>
  <Widget title="El Gamal 加密实验台：群上加解密与可延展性 CCA 攻击">
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: tab === 'calc' }" @click="tab = 'calc'">实验 1：El Gamal 加解密计算器</button>
        <button :class="{ on: tab === 'cca' }" @click="tab = 'cca'">实验 2：可延展性与 CCA 攻击实战</button>
      </div>
    </div>

    <!-- Tab 1 -->
    <div v-if="tab === 'calc'">
      <div class="ctrl">
        <div class="seg">
          <button v-for="(pr, i) in PRESETS" :key="pr.p" :class="{ on: presetIdx === i }" @click="selectPreset(i)">
            {{ pr.label }}
          </button>
        </div>
      </div>
      <p class="widget-note">{{ grp.note }}。群元素集合 𝔾 = { {{ groupElems.join(', ') }} }。</p>

      <div class="ctrl">
        <label>私钥 x ∈ ℤ<sub>{{ grp.q }}</sub>
          <input v-model.number="x" type="range" min="1" :max="grp.q - 1" style="width:110px">
          <b>{{ x }}</b>
        </label>
        <label>临时随机数 y ∈ ℤ<sub>{{ grp.q }}</sub>
          <input v-model.number="y" type="range" min="1" :max="grp.q - 1" style="width:110px">
          <b>{{ y }}</b>
        </label>
        <label>明文 m ∈ 𝔾
          <select v-model.number="m">
            <option v-for="el in groupElems" :key="el" :value="el">{{ el }}</option>
          </select>
        </label>
        <button class="btn primary" @click="randomizeY">🎲 重抽随机数 y</button>
      </div>

      <div class="stats">
        <div class="stat">
          <b>h = {{ elg.h }}</b>
          <span>公钥 pk = ⟨p={{ grp.p }}, q={{ grp.q }}, g={{ grp.g }}, h={{ grp.g }}<sup>{{ x }}</sup> mod {{ grp.p }}⟩</span>
        </div>
        <div class="stat">
          <b style="color:var(--accent)">⟨{{ elg.c1 }}, {{ elg.c2 }}⟩</b>
          <span>密文 c₁ = g<sup>y</sup>={{ elg.c1 }}，c₂ = h<sup>y</sup>·m = {{ elg.hy }}·{{ m }} mod {{ grp.p }}</span>
        </div>
        <div class="stat">
          <b class="ok-c">m̂ = {{ elg.mHat }}</b>
          <span>解密 c₂ / c₁<sup>x</sup> = {{ elg.c2 }} · ({{ elg.c1x }})⁻¹ = {{ elg.c2 }}·{{ elg.c1xInv }} mod {{ grp.p }}</span>
        </div>
      </div>

      <p class="widget-note" style="margin:6px 0 0">
        连续点击“重抽随机数 y”，观察相同明文 m = {{ m }} 每次加密都会落到全新的密文对 ⟨c₁, c₂⟩ 上，但解密永远精准还原 m̂ = {{ elg.mHat }}（因 h<sup>y</sup> = g<sup>xy</sup> = c₁<sup>x</sup> 恰好约去）。
      </p>

      <div class="out prose" style="margin-top:10px">
        <span class="lbl">乘法同态直接变换（无需私钥 x）：由当前密文 ⟨{{ elg.c1 }}, {{ elg.c2 }}⟩ 构造明文 α·m<sup>k</sup> 的合法密文</span>
        <div class="ctrl" style="margin:6px 0">
          <label>常量因子 α ∈ 𝔾
            <select v-model.number="homoAlpha">
              <option v-for="el in groupElems" :key="el" :value="el">{{ el }}</option>
            </select>
          </label>
          <label>幂次 k
            <div class="seg">
              <button v-for="k in [1, 2, 3]" :key="k" :class="{ on: homoPow === k }" @click="homoPow = k">k = {{ k }}</button>
            </div>
          </label>
        </div>
        <div>
          新密文 <code>⟨c₁<sup>{{ homoRes.k }}</sup>, α·c₂<sup>{{ homoRes.k }}</sup>⟩ mod {{ grp.p }}</code> =
          <b style="color:var(--accent)">⟨{{ homoRes.nc1 }}, {{ homoRes.nc2 }}⟩</b>
          &nbsp;→&nbsp; 用私钥解密得 <b class="ok-c">{{ homoRes.decM }}</b>，与 <code>{{ homoRes.alpha }}·{{ m }}<sup>{{ homoRes.k }}</sup> mod {{ grp.p }} = {{ homoRes.expectedM }}</code> 完全一致！
          <span class="muted">（注意：常量 α <b>只乘第二分量 c₂</b>，绝不乘第一分量 c₁！）</span>
        </div>
      </div>
    </div>

    <!-- Tab 2 -->
    <div v-else>
      <p class="widget-note">
        El Gamal 在 DDH 假设下是 CPA 安全的，但具备<b>乘法同态性（可延展性）</b>：无需知道私钥 x，敌手就能直接把 ⟨c₁, c₂⟩ 改造成关于 m² 或 α·m 的合法新密文，从而在 CCA 实验中 100% 获胜！当前群：p = 23，q = 11，g = 4，公开公钥 h = g<sup>x</sup> mod 23 = {{ CCA_H }}。
      </p>

      <div class="ctrl">
        <div class="seg">
          <button :class="{ on: ccaAttackKind === 'scale' }" @click="ccaAttackKind = 'scale'; ccaDecLog = null">方法 A：乘子缩放 ⟨c₁, α·c₂⟩ → α·m</button>
          <button :class="{ on: ccaAttackKind === 'square' }" @click="ccaAttackKind = 'square'; ccaDecLog = null">方法 B：课件平方 ⟨c₁², c₂²⟩ → m²（P60）</button>
        </div>
        <button class="btn" @click="resetCca">↺ 新一轮</button>
      </div>

      <div class="ctrl">
        <label>m₀ ∈ 𝔾
          <select v-model.number="ccaM0" :disabled="ccaPhase !== 'setup'">
            <option v-for="el in CCA_ELEMS" :key="el" :value="el">{{ el }}</option>
          </select>
        </label>
        <label>m₁ ∈ 𝔾
          <select v-model.number="ccaM1" :disabled="ccaPhase !== 'setup'">
            <option v-for="el in CCA_ELEMS" :key="el" :value="el">{{ el }}</option>
          </select>
        </label>
        <button class="btn primary" :disabled="ccaPhase !== 'setup' || ccaM0 === ccaM1" @click="startCca">
          ① 获取挑战密文 c* = ⟨c₁, c₂⟩
        </button>
      </div>

      <template v-if="ccaPhase !== 'setup'">
        <div class="out" style="margin-bottom:10px">
          <span class="lbl">挑战密文 c*（加密 m_b，b 对敌手未知）</span>
          c* = ⟨ c₁ = {{ ccaChal.c1 }}, c₂ = {{ ccaChal.c2 }} ⟩
        </div>

        <div class="ctrl">
          <label v-if="ccaAttackKind === 'scale'">选择非 1 乘子 α ∈ 𝔾
            <select v-model.number="ccaAlpha" @change="ccaDecLog = null">
              <option v-for="el in CCA_ELEMS.filter(v => v !== 1)" :key="el" :value="el">{{ el }}</option>
            </select>
          </label>
          <button class="btn primary" @click="queryCcaOracle">② 篡改构造 c′ 并提交解密预言机 Dec_sk(c′)</button>
        </div>

        <div class="out" style="margin-bottom:10px">
          <span class="lbl">敌手构造的新密文 c′（满足 c′ ≠ c*）</span>
          {{ ccaForged.formula }}
        </div>

        <div v-if="ccaDecLog" class="out prose" style="margin-bottom:10px">
          {{ ccaDecLog }}
        </div>

        <div v-if="ccaPhase === 'challenged'" class="ctrl">
          <span style="font-size:13.5px">③ 你的猜测：</span>
          <button class="btn" @click="submitCcaGuess(0)">猜 b′ = 0 (m₀ = {{ ccaM0 }})</button>
          <button class="btn" @click="submitCcaGuess(1)">猜 b′ = 1 (m₁ = {{ ccaM1 }})</button>
        </div>

        <div v-if="ccaPhase === 'done'" class="out prose">
          真实秘密比特 <b>b = {{ ccaB }}</b>（m<sub>b</sub> = {{ ccaChal.mb }}），你猜 <b>b′ = {{ ccaGuess }}</b> →
          <b :class="ccaGuess === ccaB ? 'ok-c' : 'bad-c'">
            {{ ccaGuess === ccaB ? '成功攻破 El Gamal 的 CCA 安全！' : '猜错，请重试' }}
          </b>
        </div>
      </template>
    </div>
  </Widget>
</template>

<style scoped>
.btn:disabled { opacity: .45; cursor: not-allowed; }
</style>
