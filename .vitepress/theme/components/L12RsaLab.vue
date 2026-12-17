<script setup lang="ts">
import { ref, computed } from 'vue'
import { gcdBig, egcdBig, modBig, modInvBig, modPowBig, listZnStar, integerNthRoot } from '../lib/l12'

// 教科书版 RSA 实验台：1) 密钥生成与加解密 2) 低指数小明文开方 3) 乘法同态 CCA 4) 共因子与共模攻击
const tab = ref<'calc' | 'small_e' | 'cca' | 'misuse'>('calc')

// ===== Tab 1: RSA 密钥生成与加解密 =====
interface RsaPreset {
  label: string
  p: number
  q: number
  e: number
  m: number
  note: string
}

const PRESETS: RsaPreset[] = [
  { label: '课件例 1：N=15 (3×5, e=3)', p: 3, q: 5, e: 3, m: 2, note: '原课件 P78 示例 1：N = 3×5 = 15，e = 3，加密 m = 2' },
  { label: '经典手算：N=143 (11×13, e=7)', p: 11, q: 13, e: 7, m: 42, note: '典型手算参数：N = 11×13 = 143，φ(143) = 120，e = 7 ⇒ d = 103' },
  { label: '课件例 2：N=391 (17×23, e=3)', p: 17, q: 23, e: 3, m: 158, note: '原课件 P79 示例 2（教材例 11.27）：(N, e, d) = (391, 3, 235)，m = 158 → c = 295' },
  { label: '稍大模数：N=3233 (61×53, e=17)', p: 61, q: 53, e: 17, m: 65, note: '经典教学参数：p = 61, q = 53, N = 3233, φ(N) = 3120, e = 17, d = 2753' }
]

const presetIdx = ref(2)
const pVal = ref(17)
const qVal = ref(23)
const eVal = ref(3)
const mVal = ref(158)

function applyPreset(i: number) {
  presetIdx.value = i
  const pr = PRESETS[i]
  pVal.value = pr.p
  qVal.value = pr.q
  eVal.value = pr.e
  mVal.value = pr.m
}

const rsaInfo = computed(() => {
  const p = BigInt(Math.max(2, Math.floor(pVal.value || 3)))
  const q = BigInt(Math.max(2, Math.floor(qVal.value || 5)))
  const N = p * q
  const phi = (p - 1n) * (q - 1n)
  const e = BigInt(Math.max(2, Math.floor(eVal.value || 3)))
  const gE = gcdBig(e, phi)
  const d = gE === 1n ? modInvBig(e, phi) : null
  const m = BigInt(Math.max(1, Math.floor(mVal.value || 1)))
  const mInRange = m >= 1n && m < N
  const mCoprime = gcdBig(m, N) === 1n
  const c = d !== null && mInRange ? modPowBig(m, e, N) : null
  const mHat = c !== null && d !== null ? modPowBig(c, d, N) : null
  const znStar = N <= 60n ? listZnStar(Number(N), 60) : null
  return { p, q, N, phi, e, gE, d, m, mInRange, mCoprime, c, mHat, znStar }
})

// ===== Tab 2: 低指数 e=3 小明文直接开立方攻击 =====
// 1000003 * 1000033 = 1000036000099，立方根阈值 = 10000
const SMALL_N = 1000036000099n
const SMALL_E = 3n
const THRESHOLD = 10000
const smallM = ref(2025)

const smallAttack = computed(() => {
  const m = BigInt(Math.max(2, Math.min(25000, Math.floor(smallM.value || 2))))
  const rawPow = m ** SMALL_E
  const wrapped = rawPow >= SMALL_N
  const c = rawPow % SMALL_N
  const rootRes = integerNthRoot(c, SMALL_E)
  const success = rootRes.exact && rootRes.root === m
  return { m, rawPow, wrapped, c, root: rootRes.root, exact: rootRes.exact, success }
})

// ===== Tab 3: 教科书 RSA 乘法同态 CCA 攻击 =====
const CCA_N = 391n
const CCA_E = 3n
const CCA_D = 235n
const ccaM0 = ref(104)
const ccaM1 = ref(158)
const ccaR = ref(5)
const ccaB = ref<0 | 1>(1)
const ccaPhase = ref<'setup' | 'challenged' | 'done'>('setup')
const ccaLog = ref<string | null>(null)
const ccaGuess = ref<0 | 1 | null>(null)
const ccaTick = ref(1)

const ccaData = computed(() => {
  const mb = BigInt(ccaB.value === 0 ? ccaM0.value : ccaM1.value)
  const cStar = modPowBig(mb, CCA_E, CCA_N)
  const r = BigInt(ccaR.value)
  const rValid = r > 1n && r < CCA_N && gcdBig(r, CCA_N) === 1n
  const rPowE = modPowBig(r, CCA_E, CCA_N)
  const cPrime = (cStar * rPowE) % CCA_N
  return { mb, cStar, r, rValid, rPowE, cPrime }
})

function startRsaCca() {
  ccaPhase.value = 'challenged'
  ccaLog.value = null
  ccaGuess.value = null
}

function queryRsaCca() {
  const { cStar, cPrime, r, rValid } = ccaData.value
  if (!rValid) {
    ccaLog.value = '⚠️ 请选择满足 1 < r < 391 且 gcd(r, 391) = 1 的乘子 r（例如 2, 3, 5, 7）。'
    return
  }
  if (cPrime === cStar) {
    ccaLog.value = '⛔ c′ 与 c* 相同，解密预言机拒绝！请换一个不同的乘子 r。'
    return
  }
  const mPrime = modPowBig(cPrime, CCA_D, CCA_N)
  const rInv = modInvBig(r, CCA_N) ?? 1n
  const recovered = (mPrime * rInv) % CCA_N
  const matched = Number(recovered) === ccaM0.value ? 'm₀ (b = 0)' : Number(recovered) === ccaM1.value ? 'm₁ (b = 1)' : '未知'
  ccaLog.value = `💥 预言机合法解密 c′ = ${cPrime} 得 m′ = (c′)^d mod 391 = ${mPrime}（即 r·m_b mod 391）。敌手乘以 r⁻¹ = ${rInv} (mod 391)，算得 m_b = ${mPrime} × ${rInv} mod 391 = ${recovered} → 瞬间锁定 ${matched}！`
}

function submitRsaCcaGuess(g: 0 | 1) {
  ccaGuess.value = g
  ccaPhase.value = 'done'
}

function resetRsaCca() {
  ccaTick.value += 1
  ccaB.value = (ccaTick.value % 2) as 0 | 1
  ccaPhase.value = 'setup'
  ccaLog.value = null
  ccaGuess.value = null
}

// ===== Tab 4: 密钥误用两大攻击（共享素因子 & 共模攻击）=====
const misuseKind = ref<'gcd' | 'common_mod'>('common_mod')

// 共享素因子：N1 = p * q1, N2 = p * q2
const cfP = ref(101)
const cfQ1 = ref(113)
const cfQ2 = ref(127)
const cfE1 = ref(17)
const cfE2 = ref(19)
const cfRes = computed(() => {
  const p = BigInt(cfP.value)
  const q1 = BigInt(cfQ1.value)
  const q2 = BigInt(cfQ2.value)
  const N1 = p * q1
  const N2 = p * q2
  const g = gcdBig(N1, N2)
  const rQ1 = N1 / g
  const rQ2 = N2 / g
  const phi1 = (g - 1n) * (rQ1 - 1n)
  const phi2 = (g - 1n) * (rQ2 - 1n)
  const d1 = modInvBig(BigInt(cfE1.value), phi1)
  const d2 = modInvBig(BigInt(cfE2.value), phi2)
  return { N1, N2, g, rQ1, rQ2, phi1, phi2, d1, d2 }
})

// 共模攻击：同一 N = 3233 (61*53)，两个互素指数 e1, e2 加密同一明文 m
const cmN = 3233n
const cmE1 = ref(17)
const cmE2 = ref(23)
const cmM = ref(421)
const cmRes = computed(() => {
  const e1 = BigInt(Math.max(3, cmE1.value || 17))
  const e2 = BigInt(Math.max(3, cmE2.value || 23))
  const m = BigInt(Math.max(2, Math.min(3231, cmM.value || 421)))
  const c1 = modPowBig(m, e1, cmN)
  const c2 = modPowBig(m, e2, cmN)
  const { g, x, y } = egcdBig(e1, e2)
  if (g !== 1n) {
    return { valid: false, e1, e2, m, c1, c2, g, x, y, factor: null as bigint | null, recovered: null as bigint | null, part1: 0n, part2: 0n }
  }
  const g1 = gcdBig(c1, cmN)
  const g2 = gcdBig(c2, cmN)
  if (x < 0n && g1 > 1n) {
    return { valid: true, e1, e2, m, c1, c2, g, x, y, factor: g1, recovered: m, part1: 0n, part2: 0n }
  }
  if (y < 0n && g2 > 1n) {
    return { valid: true, e1, e2, m, c1, c2, g, x, y, factor: g2, recovered: m, part1: 0n, part2: 0n }
  }
  const part1 = x >= 0n ? modPowBig(c1, x, cmN) : modPowBig(modInvBig(c1, cmN) ?? 1n, -x, cmN)
  const part2 = y >= 0n ? modPowBig(c2, y, cmN) : modPowBig(modInvBig(c2, cmN) ?? 1n, -y, cmN)
  const recovered = modBig(part1 * part2, cmN)
  return { valid: true, e1, e2, m, c1, c2, g, x, y, factor: null as bigint | null, recovered, part1, part2 }
})
</script>

<template>
  <Widget title="教科书版 RSA 实验台：加解密、低指数开方、CCA 与共模/共因子攻击">
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: tab === 'calc' }" @click="tab = 'calc'">实验 1：加解密计算器</button>
        <button :class="{ on: tab === 'small_e' }" @click="tab = 'small_e'">实验 2：低指数开方</button>
        <button :class="{ on: tab === 'cca' }" @click="tab = 'cca'">实验 3：乘法同态 CCA</button>
        <button :class="{ on: tab === 'misuse' }" @click="tab = 'misuse'">实验 4：共模 / 共因子攻击</button>
      </div>
    </div>

    <!-- Tab 1 -->
    <div v-if="tab === 'calc'">
      <div class="ctrl">
        <div class="seg">
          <button v-for="(pr, i) in PRESETS" :key="pr.label" :class="{ on: presetIdx === i }" @click="applyPreset(i)">
            {{ pr.label }}
          </button>
        </div>
      </div>
      <p class="widget-note">{{ PRESETS[presetIdx].note }}</p>

      <div class="ctrl">
        <label>公钥指数 e
          <input v-model.number="eVal" type="number" min="2" max="999" style="width:76px">
        </label>
        <label>明文 m ∈ ℤ*<sub>{{ rsaInfo.N }}</sub>
          <input v-model.number="mVal" type="number" min="1" :max="Number(rsaInfo.N) - 1" style="width:88px">
        </label>
      </div>

      <div class="stats">
        <div class="stat">
          <b>N = {{ rsaInfo.N }}</b>
          <span>{{ rsaInfo.p }} × {{ rsaInfo.q }}，φ(N) = {{ rsaInfo.phi }}</span>
        </div>
        <div class="stat">
          <b :class="rsaInfo.d !== null ? 'ok-c' : 'bad-c'">{{ rsaInfo.d !== null ? `d = ${rsaInfo.d}` : '无效 e' }}</b>
          <span>{{ rsaInfo.d !== null ? `满足 e·d ≡ 1 (mod ${rsaInfo.phi})` : `gcd(${rsaInfo.e}, ${rsaInfo.phi}) = ${rsaInfo.gE} ≠ 1` }}</span>
        </div>
        <div class="stat">
          <b style="color:var(--accent)">{{ rsaInfo.c !== null ? `c = ${rsaInfo.c}` : '—' }}</b>
          <span>加密 [m<sup>e</sup> mod N]</span>
        </div>
        <div class="stat">
          <b class="ok-c">{{ rsaInfo.mHat !== null ? `m̂ = ${rsaInfo.mHat}` : '—' }}</b>
          <span>解密 [c<sup>d</sup> mod N]</span>
        </div>
      </div>

      <div v-if="!rsaInfo.mCoprime && rsaInfo.mInRange" class="out prose" style="margin-top:8px">
        <b class="bad-c">提示：</b>当前 m = {{ rsaInfo.m }} 与 N = {{ rsaInfo.N }} 不互素（gcd = {{ gcdBig(rsaInfo.m, rsaInfo.N) }}），不在教科书 RSA 定义的消息空间 ℤ*<sub>N</sub> 内（虽由中国剩余定理仍能解回，但现实中泄露了 N 的素因子！）。
      </div>

      <div v-if="rsaInfo.znStar" class="out prose" style="margin-top:8px">
        <span class="lbl">消息空间 ℤ*<sub>{{ rsaInfo.N }}</sub>（共 φ({{ rsaInfo.N }}) = {{ rsaInfo.phi }} 个元素）</span>
        { {{ rsaInfo.znStar.join(', ') }} }
      </div>
    </div>

    <!-- Tab 2 -->
    <div v-else-if="tab === 'small_e'">
      <p class="widget-note">
        呼应课件 P82：RSA 假设要求密文在 ℤ*<sub>N</sub> 上均匀分布。若使用低公钥指数 <code>e = 3</code> 且未填充的明文 <code>m</code> 很短（满足 <code>m &lt; N<sup>1/3</sup></code>），那么 <code>m³ &lt; N</code> <b>根本不发生模约简</b>！敌手无需分解 N，直接对整数密文 c 开立方就能瞬间恢复明文。
      </p>

      <div class="ctrl">
        <label>明文 m = <b>{{ smallM }}</b>（回绕阈值 ⌊N<sup>1/3</sup>⌋ = {{ THRESHOLD }}）
          <input v-model.number="smallM" type="range" min="10" max="15000" step="5" style="width:200px">
        </label>
        <button class="btn" @click="smallM = 2025">设 m = 2025（小于阈值）</button>
        <button class="btn" @click="smallM = 12345">设 m = 12345（大于阈值）</button>
      </div>

      <div class="out" style="margin-bottom:10px">
        <span class="lbl">模数 N = {{ SMALL_N.toString() }}（e = 3）</span>
        m³ = {{ smallAttack.rawPow.toString() }} {{ smallAttack.wrapped ? '≥ N（发生模约简！）' : '< N（未触发取模！）' }}<br>
        密文 c = m³ mod N = {{ smallAttack.c.toString() }}
      </div>

      <div class="out prose">
        <b :class="smallAttack.success ? 'bad-c' : 'ok-c'">
          {{ smallAttack.success ? '💥 直接开立方攻击成功！' : '🛡️ 直接整数开立方失败（已发生模约简）' }}
        </b>
        <div>
          敌手计算整数立方根 ⌊c<sup>1/3</sup>⌋ = <b>{{ smallAttack.root.toString() }}</b>
          {{ smallAttack.success
            ? `，且 ${smallAttack.root}³ = c 精确成立 → 无需私钥 d，明文 m = ${smallAttack.m} 瞬间暴露！`
            : `，但 ${smallAttack.root}³ ≠ c（原明文 m = ${smallAttack.m} 已绕过模数 N）。可见必须用随机填充把输入拉满并均匀化到 ℤ*_N！` }}
        </div>
      </div>
    </div>

    <!-- Tab 3 -->
    <div v-else-if="tab === 'cca'">
      <p class="widget-note">
        教科书 RSA 具有天然的<b>乘法同态性</b>：<code>Enc(r)·Enc(m) ≡ (r·m)<sup>e</sup> ≡ Enc(r·m) (mod N)</code>。因此在 CCA 实验中，敌手把挑战密文 <code>c*</code> 乘上 <code>r<sup>e</sup> mod N</code> 得到合法新密文 <code>c′ ≠ c*</code>，问一次解密预言机再乘 <code>r⁻¹</code> 即可 100% 恢复明文！当前公钥：N = 391，e = 3。
      </p>

      <div class="ctrl">
        <label>m₀ ∈ ℤ*<sub>391</sub>
          <input v-model.number="ccaM0" type="number" min="2" max="389" :disabled="ccaPhase !== 'setup'" style="width:76px">
        </label>
        <label>m₁ ∈ ℤ*<sub>391</sub>
          <input v-model.number="ccaM1" type="number" min="2" max="389" :disabled="ccaPhase !== 'setup'" style="width:76px">
        </label>
        <button class="btn primary" :disabled="ccaPhase !== 'setup' || ccaM0 === ccaM1" @click="startRsaCca">
          ① 获取挑战密文 c*
        </button>
        <button class="btn" @click="resetRsaCca">↺ 新一轮</button>
      </div>

      <template v-if="ccaPhase !== 'setup'">
        <div class="out" style="margin-bottom:10px">
          <span class="lbl">挑战密文 c* = m_b³ mod 391（b 保密）</span>
          c* = {{ ccaData.cStar.toString() }}
        </div>

        <div class="ctrl">
          <label>随机盲化因子 r ∈ ℤ*<sub>391</sub>
            <input v-model.number="ccaR" type="number" min="2" max="389" style="width:76px" @input="ccaLog = null">
          </label>
          <button class="btn primary" @click="queryRsaCca">② 构造 c′ = c* · r³ mod 391 并查 Dec_sk(c′)</button>
        </div>

        <div class="out" style="margin-bottom:10px">
          <span class="lbl">构造的新密文 c′（无需私钥）</span>
          r³ mod 391 = {{ ccaData.rPowE.toString() }} &nbsp;⇒&nbsp; c′ = {{ ccaData.cStar.toString() }} × {{ ccaData.rPowE.toString() }} mod 391 = {{ ccaData.cPrime.toString() }}
        </div>

        <div v-if="ccaLog" class="out prose" style="margin-bottom:10px">{{ ccaLog }}</div>

        <div v-if="ccaPhase === 'challenged'" class="ctrl">
          <span style="font-size:13.5px">③ 你的猜测：</span>
          <button class="btn" @click="submitRsaCcaGuess(0)">猜 b′ = 0 (m₀ = {{ ccaM0 }})</button>
          <button class="btn" @click="submitRsaCcaGuess(1)">猜 b′ = 1 (m₁ = {{ ccaM1 }})</button>
        </div>

        <div v-if="ccaPhase === 'done'" class="out prose">
          真实秘密比特 <b>b = {{ ccaB }}</b>（m<sub>b</sub> = {{ ccaData.mb.toString() }}），你猜 <b>b′ = {{ ccaGuess }}</b> →
          <b :class="ccaGuess === ccaB ? 'ok-c' : 'bad-c'">
            {{ ccaGuess === ccaB ? '成功攻破教科书 RSA 的 CCA 安全！' : '猜错，请重试' }}
          </b>
        </div>
      </template>
    </div>

    <!-- Tab 4: 密钥误用两大攻击 -->
    <div v-else>
      <div class="ctrl">
        <div class="seg">
          <button :class="{ on: misuseKind === 'common_mod' }" @click="misuseKind = 'common_mod'">共模攻击（同 N 异 e₁, e₂）</button>
          <button :class="{ on: misuseKind === 'gcd' }" @click="misuseKind = 'gcd'">共享素因子攻击（gcd(N₁, N₂) &gt; 1）</button>
        </div>
      </div>

      <template v-if="misuseKind === 'common_mod'">
        <p class="widget-note">
          同一条消息 <code>m</code> 在<b>相同模数 N = 3233</b> 下用两个互素公钥指数 <code>e₁, e₂</code> 分别加密得 <code>c₁, c₂</code>。敌手无需分解 N，直接跑扩展欧几里得求 <code>x·e₁ + y·e₂ = 1</code>，再算 <code>c₁<sup>x</sup>·c₂<sup>y</sup> mod N</code> 瞬间恢复明文 m！
        </p>
        <div class="ctrl">
          <label>明文 m <input v-model.number="cmM" type="number" min="2" max="3231" style="width:76px"></label>
          <label>e₁ <input v-model.number="cmE1" type="number" min="3" max="97" style="width:66px"></label>
          <label>e₂ <input v-model.number="cmE2" type="number" min="3" max="97" style="width:66px"></label>
          <button class="btn" @click="cmM = 61">试试 m = 61（触发 gcd(c₁,N)&gt;1 分支）</button>
        </div>
        <div class="out" style="margin-bottom:10px">
          <span class="lbl">截获的两份密文（N = 3233）</span>
          c₁ = {{ cmRes.m }}<sup>{{ cmRes.e1 }}</sup> mod 3233 = {{ cmRes.c1 }} &nbsp;|&nbsp;
          c₂ = {{ cmRes.m }}<sup>{{ cmRes.e2 }}</sup> mod 3233 = {{ cmRes.c2 }}
        </div>
        <div v-if="!cmRes.valid" class="out prose">
          <b class="bad-c">提示：</b>当前 gcd({{ cmRes.e1 }}, {{ cmRes.e2 }}) = {{ cmRes.g }} ≠ 1，请选用互素的 e₁ 与 e₂（如 17 与 23）。
        </div>
        <div v-else-if="cmRes.factor" class="out prose">
          <b class="bad-c">💥 触发稀有分支：gcd(密文, N) = {{ cmRes.factor }} &gt; 1！</b>
          <div>求负指数模逆时发现密文与 N 不互素，直接白捡非平凡素因子 <b>p = {{ cmRes.factor }}</b>（q = {{ cmN / cmRes.factor }}），瞬间分解 N 并算出私钥恢复全部密文（含 m = {{ cmRes.m }}）！</div>
        </div>
        <div v-else class="out prose">
          <div>① 扩展欧几里得求得贝祖系数：<b>x = {{ cmRes.x }}</b>，<b>y = {{ cmRes.y }}</b>（验证：({{ cmRes.x }})·{{ cmRes.e1 }} + ({{ cmRes.y }})·{{ cmRes.e2 }} = 1，必一正一负！）</div>
          <div>② 处理负指数（先求模逆再乘幂）：c₁<sup>{{ cmRes.x }}</sup> ≡ <b>{{ cmRes.part1 }}</b>，c₂<sup>{{ cmRes.y }}</sup> ≡ <b>{{ cmRes.part2 }}</b> (mod 3233)</div>
          <div>③ 相乘恢复明文：{{ cmRes.part1 }} × {{ cmRes.part2 }} mod 3233 = <b class="ok-c">{{ cmRes.recovered }}</b>（与真实明文 m = {{ cmRes.m }} 精准一致！）</div>
        </div>
      </template>

      <template v-else>
        <p class="widget-note">
          若两位用户因随机数熵不足导致模数 <code>N₁ = p·q₁</code> 与 <code>N₂ = p·q₂</code>（N₁ ≠ N₂）共享同一个素因子 <code>p</code>，只需对公开的 N₁ 与 N₂ 运行一次极快的欧几里得算法 <code>gcd(N₁, N₂)</code>，两位用户的私钥立刻双双沦陷！
        </p>
        <div class="ctrl">
          <label>公共素因子 p
            <select v-model.number="cfP">
              <option :value="101">101</option>
              <option :value="131">131</option>
              <option :value="199">199</option>
            </select>
          </label>
          <label>Alice 另一素数 q₁
            <select v-model.number="cfQ1">
              <option :value="113">113</option>
              <option :value="149">149</option>
            </select>
          </label>
          <label>Bob 另一素数 q₂
            <select v-model.number="cfQ2">
              <option :value="127">127</option>
              <option :value="157">157</option>
            </select>
          </label>
        </div>
        <div class="stats">
          <div class="stat"><b>N₁ = {{ cfRes.N1 }}</b><span>Alice 公钥模数（e₁ = {{ cfE1 }}）</span></div>
          <div class="stat"><b>N₂ = {{ cfRes.N2 }}</b><span>Bob 公钥模数（e₂ = {{ cfE2 }}）</span></div>
          <div class="stat"><b class="bad-c">p = {{ cfRes.g }}</b><span>一步 gcd(N₁, N₂) 瞬间击穿分解！</span></div>
        </div>
        <div class="out prose">
          <div>① 除法立得：q₁ = N₁/p = <b>{{ cfRes.rQ1 }}</b>，q₂ = N₂/p = <b>{{ cfRes.rQ2 }}</b></div>
          <div>② 欧拉函数：φ(N₁) = <b>{{ cfRes.phi1 }}</b>，φ(N₂) = <b>{{ cfRes.phi2 }}</b></div>
          <div>③ 私钥双双泄露：Alice 私钥 <b class="bad-c">d₁ = {{ cfRes.d1 ?? '—' }}</b>，Bob 私钥 <b class="bad-c">d₂ = {{ cfRes.d2 ?? '—' }}</b>！</div>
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
