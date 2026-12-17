<script setup lang="ts">
import { ref, computed } from 'vue'
import { modPow, modInv, hashToZq } from '../lib/l13'

interface GroupPreset {
  label: string
  p: number
  q: number
  g: number
}

const GROUPS: GroupPreset[] = [
  { label: 'ℤ*₄₇ 的 23 阶子群 (p=47, q=23, g=2)', p: 47, q: 23, g: 2 },
  { label: 'ℤ*₁₀₇ 的 53 阶子群 (p=107, q=53, g=4)', p: 107, q: 53, g: 4 }
]

const grpIdx = ref(0)
const tab = ref<'id' | 'zk' | 'fs' | 'reuse'>('id')

const grp = computed(() => GROUPS[grpIdx.value])
const x = ref(7) // 私钥 x ∈ Z_q
const safeX = computed(() => ((Math.floor(x.value) % grp.value.q) + grp.value.q) % grp.value.q || 1)
const y = computed(() => modPow(grp.value.g, safeX.value, grp.value.p))

// ① 三轮身份识别
const bId = ref(11)
const aId = ref(5)
const safeB = computed(() => ((Math.floor(bId.value) % grp.value.q) + grp.value.q) % grp.value.q)
const safeA = computed(() => ((Math.floor(aId.value) % grp.value.q) + grp.value.q) % grp.value.q)
const idI = computed(() => modPow(grp.value.g, safeB.value, grp.value.p))
const idX = computed(() => (safeA.value * safeX.value + safeB.value) % grp.value.q)
const idLhs = computed(() => (modPow(y.value, safeA.value, grp.value.p) * idI.value) % grp.value.p)
const idRhs = computed(() => modPow(grp.value.g, idX.value, grp.value.p))

// ② 零知识模拟器 S（不知道 x！）
const simA = ref(9)
const simX = ref(14)
const safeSimA = computed(() => ((Math.floor(simA.value) % grp.value.q) + grp.value.q) % grp.value.q)
const safeSimX = computed(() => ((Math.floor(simX.value) % grp.value.q) + grp.value.q) % grp.value.q)
const simI = computed(() => {
  const gx = modPow(grp.value.g, safeSimX.value, grp.value.p)
  const negA = (grp.value.q - safeSimA.value) % grp.value.q
  const yNegA = modPow(y.value, negA, grp.value.p)
  return (gx * yNegA) % grp.value.p
})
const simLhs = computed(() => (modPow(y.value, safeSimA.value, grp.value.p) * simI.value) % grp.value.p)
const simRhs = computed(() => modPow(grp.value.g, safeSimX.value, grp.value.p))

function rollSim() {
  simA.value = (simA.value * 7 + 3) % grp.value.q
  simX.value = (simX.value * 11 + 5) % grp.value.q
}

// ③ Fiat-Shamir Schnorr 签名
const fsMsg = ref('Transfer 500 to Bob')
const fsB = ref(13)
const tamperMsg = ref(false)
const safeFsB = computed(() => ((Math.floor(fsB.value) % grp.value.q) + grp.value.q) % grp.value.q)
const fsI = computed(() => modPow(grp.value.g, safeFsB.value, grp.value.p))
const fsA = computed(() => hashToZq(`${fsI.value}|${fsMsg.value}`, grp.value.q))
const fsX = computed(() => (fsA.value * safeX.value + safeFsB.value) % grp.value.q)

const verifyMsg = computed(() => (tamperMsg.value ? fsMsg.value + '!' : fsMsg.value))
const fsIPrime = computed(() => {
  const gx = modPow(grp.value.g, fsX.value, grp.value.p)
  const negA = (grp.value.q - fsA.value) % grp.value.q
  const yNegA = modPow(y.value, negA, grp.value.p)
  return (gx * yNegA) % grp.value.p
})
const fsCheckA = computed(() => hashToZq(`${fsIPrime.value}|${verifyMsg.value}`, grp.value.q))
const fsValid = computed(() => fsCheckA.value === fsA.value)

// ④ 随机数 b 漏洞（复用 / 计数器递增）& 可靠性提取私钥
const reuseB = ref(6)
const nonceMode = ref<'same' | 'inc1' | 'step'>('inc1')
const nonceDelta = ref(3)
const reuseM1 = ref('Approve Proposal A')
const reuseM2 = ref('Approve Proposal B')
const safeReuseB = computed(() => ((Math.floor(reuseB.value) % grp.value.q) + grp.value.q) % grp.value.q)
const activeDelta = computed(() => {
  if (nonceMode.value === 'same') return 0
  if (nonceMode.value === 'inc1') return 1
  return ((Math.floor(nonceDelta.value) % grp.value.q) + grp.value.q) % grp.value.q
})
const reuseB2 = computed(() => (safeReuseB.value + activeDelta.value) % grp.value.q)
const reuseI1 = computed(() => modPow(grp.value.g, safeReuseB.value, grp.value.p))
const reuseI2 = computed(() => modPow(grp.value.g, reuseB2.value, grp.value.p))
const rA1 = computed(() => hashToZq(`${reuseI1.value}|${reuseM1.value}`, grp.value.q))
const rA2 = computed(() => {
  let a2 = hashToZq(`${reuseI2.value}|${reuseM2.value}`, grp.value.q)
  if (a2 === rA1.value) a2 = (a2 + 1) % grp.value.q
  return a2
})
const rX1 = computed(() => (rA1.value * safeX.value + safeReuseB.value) % grp.value.q)
const rX2 = computed(() => (rA2.value * safeX.value + reuseB2.value) % grp.value.q)
const diffX = computed(() => ((rX2.value - rX1.value - activeDelta.value) % grp.value.q + grp.value.q) % grp.value.q)
const diffA = computed(() => ((rA2.value - rA1.value) % grp.value.q + grp.value.q) % grp.value.q)
const invDiffA = computed(() => modInv(diffA.value, grp.value.q) ?? 1)
const recoveredX = computed(() => (diffX.value * invDiffA.value) % grp.value.q)
const recoveredB = computed(() => ((rX1.value - rA1.value * recoveredX.value) % grp.value.q + grp.value.q) % grp.value.q)
</script>

<template>
  <Widget title="Schnorr 身份识别、零知识模拟、Fiat–Shamir 签名与随机数复用攻防台">
    <div class="ctrl">
      <label>
        循环群：
        <select v-model.number="grpIdx">
          <option v-for="(item, idx) in GROUPS" :key="item.label" :value="idx">{{ item.label }}</option>
        </select>
      </label>
      <label>
        私钥 x ∈ ℤ<sub>q</sub>：
        <input v-model.number="x" type="range" :min="1" :max="grp.q - 1" />
        <code>x = {{ safeX }}</code>
      </label>
    </div>

    <div class="stats">
      <div class="stat"><b>q = {{ grp.q }}</b><span>素数群阶</span></div>
      <div class="stat"><b>g = {{ grp.g }}</b><span>生成元 (mod {{ grp.p }})</span></div>
      <div class="stat"><b>y = {{ y }}</b><span>公钥 gˣ mod {{ grp.p }}</span></div>
    </div>

    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: tab === 'id' }" @click="tab = 'id'">① 三轮身份识别</button>
        <button :class="{ on: tab === 'zk' }" @click="tab = 'zk'">② 零知识模拟器 S</button>
        <button :class="{ on: tab === 'fs' }" @click="tab = 'fs'">③ Fiat–Shamir 签名</button>
        <button :class="{ on: tab === 'reuse' }" @click="tab = 'reuse'">④ Nonce 漏洞（复用 / 计数器 b+1）</button>
      </div>
    </div>

    <!-- ① 身份识别 -->
    <template v-if="tab === 'id'">
      <div class="ctrl">
        <label>
          承诺随机数 b：
          <input v-model.number="bId" type="range" :min="0" :max="grp.q - 1" />
          <code>{{ safeB }}</code>
        </label>
        <label>
          验证者挑战 a：
          <input v-model.number="aId" type="range" :min="0" :max="grp.q - 1" />
          <code>{{ safeA }}</code>
        </label>
      </div>

      <svg viewBox="0 0 680 185" style="width:100%;height:auto;display:block;margin:8px 0">
        <defs>
          <marker id="l13sc-r" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 z" style="fill:var(--def)" />
          </marker>
          <marker id="l13sc-l" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 z" style="fill:var(--prin)" />
          </marker>
        </defs>
        <!-- Prover -->
        <rect x="16" y="12" width="176" height="160" rx="10" style="fill:var(--def-bg);stroke:var(--def)" stroke-width="1.6" />
        <text x="104" y="36" text-anchor="middle" font-size="13.5" font-weight="700" style="fill:var(--def)">证明者 Prover</text>
        <text x="104" y="58" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">持有私钥 x = {{ safeX }}</text>
        <text x="104" y="88" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">选 b = {{ safeB }}，算 I = gᵇ = {{ idI }}</text>
        <text x="104" y="138" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">X = [a·x + b mod q] = {{ idX }}</text>

        <!-- Verifier -->
        <rect x="488" y="12" width="176" height="160" rx="10" style="fill:var(--prin-bg);stroke:var(--prin)" stroke-width="1.6" />
        <text x="576" y="36" text-anchor="middle" font-size="13.5" font-weight="700" style="fill:var(--prin)">验证者 Verifier</text>
        <text x="576" y="58" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">仅知公钥 y = {{ y }}</text>
        <text x="576" y="106" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">随机选挑战 a = {{ safeA }}</text>
        <text x="576" y="150" text-anchor="middle" font-size="11.5" font-weight="700" style="fill:var(--ex)">
          y<tspan baseline-shift="super" font-size="9">a</tspan>·I = {{ idLhs }} = g<tspan baseline-shift="super" font-size="9">X</tspan> = {{ idRhs }} ✓
        </text>

        <!-- Round 1 -->
        <line x1="196" y1="68" x2="482" y2="68" style="stroke:var(--def)" stroke-width="1.8" marker-end="url(#l13sc-r)" />
        <text x="340" y="61" text-anchor="middle" font-size="12" font-weight="600" style="fill:var(--def)">第 1 轮：发送承诺 I = {{ idI }}</text>
        <!-- Round 2 -->
        <line x1="484" y1="108" x2="198" y2="108" style="stroke:var(--prin)" stroke-width="1.8" marker-end="url(#l13sc-l)" />
        <text x="340" y="101" text-anchor="middle" font-size="12" font-weight="600" style="fill:var(--prin)">第 2 轮：发送挑战 a = {{ safeA }}</text>
        <!-- Round 3 -->
        <line x1="196" y1="148" x2="482" y2="148" style="stroke:var(--def)" stroke-width="1.8" marker-end="url(#l13sc-r)" />
        <text x="340" y="141" text-anchor="middle" font-size="12" font-weight="600" style="fill:var(--def)">第 3 轮：回复响应 X = {{ idX }}</text>
      </svg>

      <div class="out">
        <span class="lbl">完备性核验：</span>
        y<sup>a</sup> · I = {{ y }}<sup>{{ safeA }}</sup> · {{ idI }} mod {{ grp.p }} = <b>{{ idLhs }}</b>；
        g<sup>X</sup> = {{ grp.g }}<sup>{{ idX }}</sup> mod {{ grp.p }} = <b>{{ idRhs }}</b> ⇒
        <b class="ok-c">验证通过（未暴露私钥 x）</b>
      </div>
    </template>

    <!-- ② 零知识模拟器 -->
    <template v-else-if="tab === 'zk'">
      <p class="widget-note">
        模拟器 <b>S 完全不知道私钥 x</b>，仅拿到公开参数 (p, q, g, y)。它“倒着构造”：先均匀抽 (ã, X̃) ∈ ℤ<sub>q</sub>²，再反算 Ĩ := g<sup>X̃</sup> · y<sup>−ã</sup> mod p。
      </p>
      <div class="ctrl">
        <label>
          模拟挑战 ã：
          <input v-model.number="simA" type="range" :min="0" :max="grp.q - 1" />
          <code>{{ safeSimA }}</code>
        </label>
        <label>
          模拟响应 X̃：
          <input v-model.number="simX" type="range" :min="0" :max="grp.q - 1" />
          <code>{{ safeSimX }}</code>
        </label>
        <button class="btn primary" @click="rollSim">再采样一组 (ã, X̃)</button>
      </div>
      <div class="out">
        <span class="lbl">模拟器 S 输出的对话记录 (Ĩ, ã, X̃)：</span>
        Ĩ = {{ grp.g }}<sup>{{ safeSimX }}</sup> · {{ y }}<sup>−{{ safeSimA }}</sup> mod {{ grp.p }} = <b>{{ simI }}</b>
        ⇒ 记录 = <b>({{ simI }}, {{ safeSimA }}, {{ safeSimX }})</b>
      </div>
      <div class="out" style="margin-top:8px">
        <span class="lbl">第三方校验模拟器产物：</span>
        y<sup>ã</sup> · Ĩ = {{ simLhs }}，g<sup>X̃</sup> = {{ simRhs }} ⇒ <b class="ok-c">与真实对话分布完全相同！</b>
      </div>
      <p class="widget-note" style="margin-top:10px;margin-bottom:0">
        <b>为何这不意味着 S 能冒充 Prover？</b>因为真实交互里 Prover 必须<b>先交出 I，之后才看到随机挑战 a</b>；而模拟器 S 是“事后造历史”，提前选好了 ã 才反推 Ĩ。正因 S 不用私钥就能造出同分布记录，被动窃听者从真实对话中<b>学不到任何关于 x 的额外知识</b>。
      </p>
    </template>

    <!-- ③ Fiat-Shamir 签名 -->
    <template v-else-if="tab === 'fs'">
      <p class="widget-note">
        Fiat–Shamir 变换把验证者的随机挑战替换为哈希函数 <b>a := H(I, m)</b>，让签名者本地一步完成非交互签名 (a, X)：
      </p>
      <div class="ctrl">
        <label>
          消息 m：
          <input v-model="fsMsg" type="text" style="width:210px" />
        </label>
        <label>
          随机数 b：
          <input v-model.number="fsB" type="range" :min="0" :max="grp.q - 1" />
          <code>{{ safeFsB }}</code>
        </label>
        <button class="btn" :class="{ primary: tamperMsg }" @click="tamperMsg = !tamperMsg">
          {{ tamperMsg ? '恢复原消息' : '篡改传输中的消息 m' }}
        </button>
      </div>
      <table class="mini-table">
        <thead>
          <tr>
            <th>阶段</th>
            <th>运算步骤</th>
            <th>当前数值</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Sign (sk = {{ safeX }})</td>
            <td>I := gᵇ mod p；a := H(I, m) mod q；X := [ax + b mod q]</td>
            <td>I = {{ fsI }}，a = {{ fsA }}，X = {{ fsX }} ⇒ 签名 <b>(a={{ fsA }}, X={{ fsX }})</b></td>
          </tr>
          <tr>
            <td>Vrfy (pk = y={{ y }})</td>
            <td>计算 I′ := g<sup>X</sup> · y<sup>−a</sup> mod p，检查 H(I′, m_recv) ≟ a</td>
            <td>
              m_recv = "{{ verifyMsg }}"；I′ = {{ fsIPrime }}；H(I′, m_recv) = <b>{{ fsCheckA }}</b>
              ⇒ <b :class="fsValid ? 'ok-c' : 'bad-c'">{{ fsValid ? '等于 a，验签返回 1' : '≠ a=' + fsA + '，验签返回 0（篡改被识破）' }}</b>
            </td>
          </tr>
        </tbody>
      </table>
    </template>

    <!-- ④ 随机数复用 / 计数器递增 / 可靠性提取 -->
    <template v-else>
      <p class="widget-note">
        Nonce 随机数 b 充当保护 ax 的一次性掩码（OTP）：只要两条签名的随机数满足已知线性关系（<b>相同复用 b₂ = b₁</b>，或<b>计数器递增 b₂ = b₁ + 1</b>，乃至已知步长 b₂ = b₁ + Δ），敌手仅凭两条公开签名即可在 ℤ<sub>q</sub>（素数群阶！）中消去 b₁ 并一次求逆还原长期私钥 x！
      </p>
      <div class="ctrl">
        <div class="seg">
          <button :class="{ on: nonceMode === 'same' }" @click="nonceMode = 'same'">复用相同 b（Δ = 0）</button>
          <button :class="{ on: nonceMode === 'inc1' }" @click="nonceMode = 'inc1'">计数器递增 b+1（Δ = 1）</button>
          <button :class="{ on: nonceMode === 'step' }" @click="nonceMode = 'step'">固定步长 b+Δ</button>
        </div>
        <label v-if="nonceMode === 'step'">
          步长 Δ：
          <input v-model.number="nonceDelta" type="range" :min="1" :max="grp.q - 1" />
          <code>Δ = {{ activeDelta }}</code>
        </label>
      </div>
      <div class="ctrl">
        <label>
          首次随机数 b₁：
          <input v-model.number="reuseB" type="range" :min="0" :max="grp.q - 1" />
          <code>b₁ = {{ safeReuseB }}</code> → <code>b₂ = {{ reuseB2 }}</code>
        </label>
        <label>
          消息 1：
          <input v-model="reuseM1" type="text" style="width:155px" />
        </label>
        <label>
          消息 2：
          <input v-model="reuseM2" type="text" style="width:155px" />
        </label>
      </div>
      <div class="out">
        <span class="lbl">截获的两份连续公开签名（满足 b₂ ≡ b₁ + {{ activeDelta }} mod {{ grp.q }}）：</span>
        σ₁ = (a₁={{ rA1 }}, X₁={{ rX1 }})（I₁={{ reuseI1 }}，方程：X₁ ≡ {{ rA1 }}·x + b₁ mod {{ grp.q }}）<br />
        σ₂ = (a₂={{ rA2 }}, X₂={{ rX2 }})（I₂={{ reuseI2 }}，方程：X₂ ≡ {{ rA2 }}·x + b₁ + {{ activeDelta }} mod {{ grp.q }}）
      </div>
      <div class="out" style="margin-top:8px">
        <span class="lbl">两式相减消去 b₁，因 a₂ ≠ a₁ 且 q = {{ grp.q }} 为素数，逆元必存在：</span>
        (X₂ − X₁ − {{ activeDelta }}) mod {{ grp.q }} = {{ diffX }}，(a₂ − a₁) mod {{ grp.q }} = {{ diffA }}，(a₂ − a₁)⁻¹ mod {{ grp.q }} = {{ invDiffA }}<br />
        恢复私钥 x = {{ diffX }} × {{ invDiffA }} mod {{ grp.q }} = <b class="bad-c">{{ recoveredX }}</b>
        （真实私钥 x = {{ safeX }}，<b class="bad-c">100% 精确还原！</b>顺带还原 b₁ = {{ recoveredB }}）
      </div>
    </template>
  </Widget>
</template>
