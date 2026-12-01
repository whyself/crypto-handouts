<script setup lang="ts">
import { ref, computed } from 'vue'
import { toyPrfStr, hex } from '../lib/l07'

// 三种 AE 组合方式对比：Encrypt-and-Authenticate (E&M) / Authenticate-then-Encrypt (MtE) / Encrypt-then-Authenticate (EtM)
type AeStyle = 'eam' | 'mte' | 'etm'

const style = ref<AeStyle>('etm')
const msg = ref('PAY BOB $100')
const tampered = ref(false)
const sendTwice = ref(false)

const KE = 0x4b1d92f3
const KM = 0x8e3a71c5

// 模拟一次随机化加密（两次发送用不同随机数 r1 / r2）
const c1Hex = computed(() => `R1:${hex(toyPrfStr(KE, `R1|${msg.value}`, 16), 16)}`)
const c2Hex = computed(() => `R2:${hex(toyPrfStr(KE, `R2|${msg.value}`, 16), 16)}`)

// 确定性 MAC（现实中绝大多数 MAC 都是确定性的）
const tagM = computed(() => hex(toyPrfStr(KM, msg.value, 16), 16))
const tagC1 = computed(() => hex(toyPrfStr(KM, c1Hex.value, 16), 16))
const tagC2 = computed(() => hex(toyPrfStr(KM, c2Hex.value, 16), 16))

// MtE 密文包含 (m || t)
const mteC1 = computed(() => `R1:${hex(toyPrfStr(KE, `R1|${msg.value}|${tagM.value}`, 16), 16)}`)
const mteC2 = computed(() => `R2:${hex(toyPrfStr(KE, `R2|${msg.value}|${tagM.value}`, 16), 16)}`)

const META: Record<AeStyle, {
  name: string
  en: string
  formula: string
  verdict: string
  safe: boolean
  sendSteps: string[]
  recvSteps: string[]
  weakness: string
}> = {
  eam: {
    name: '加密与认证（E&M）',
    en: 'Encrypt-and-Authenticate',
    formula: 'c ← Enc_{kE}(m)，t ← Mac_{kM}(m)，发送 (c, t)',
    verdict: '一般不安全（可能破坏保密性 / CPA 安全）',
    safe: false,
    sendSteps: ['并行计算密文 c ← Enc(m)', '直接对明文算标签 t ← Mac(m)', '发送 (c, t)'],
    recvSteps: ['先解密 c 得到 m', '再检验 Vrfy(m, t)', '通过则输出 m，否则输出 ⊥'],
    weakness: '安全 MAC 不保证任何保密性！现实中 MAC 几乎都是确定性的：对同一条明文发送两次，密文虽然变了，但标签 t 完全一样，敌手立刻就能看出两次发了同一条消息（甚至某些合法安全 MAC 可能直接把明文一部分放进标签里）。'
  },
  mte: {
    name: '先认证后加密（MtE）',
    en: 'Authenticate-then-Encrypt',
    formula: 't ← Mac_{kM}(m)，c ← Enc_{kE}(m ‖ t)，发送 c',
    verdict: '一般不安全（不保证密文完整性，易受解密侧信道攻击）',
    safe: false,
    sendSteps: ['对明文算标签 t ← Mac(m)', '把 (m ‖ t) 一起加密得 c', '发送 c'],
    recvSteps: ['被迫先解密 c 得到 m ‖ t', '再验证 Vrfy(m, t)', '通过输出 m，否则输出 ⊥'],
    weakness: '密文 c 本身没有经过认证！敌手篡改 c 发给接收方，接收方必须先运行解密与去填充（Unpad），再验签。若解密阶段的“填充错误”与验签阶段的“MAC 错误”表现有细微差异（报错码或耗时），就会演变为致命的 Padding Oracle、POODLE 与 Lucky 13 攻击。'
  },
  etm: {
    name: '先加密后认证（EtM）',
    en: 'Encrypt-then-Authenticate（构造 4.18，推荐）',
    formula: 'c ← Enc_{kE}(m)，t ← Mac_{kM}(c)，发送 ⟨c, t⟩',
    verdict: '通用安全！满足 CCA 安全 + 不可伪造（定理 4.19）',
    safe: true,
    sendSteps: ['先加密明文得 c ← Enc(m)', '再对密文算标签 t ← Mac(c)', '发送 ⟨c, t⟩'],
    recvSteps: ['先验签 Vrfy(c, t)！不通过立刻输出 ⊥', '只有验签通过，才解密 Dec(c)', '输出明文 m'],
    weakness: '当 Π_E 是任意 CPA 安全加密、Π_M 是任意强安全 MAC 且使用独立密钥 (k_E, k_M) 时，EtM 严格构成认证加密（定理 4.19）。任何非法密文在进入解密器之前就被验签拦在门外。'
  }
}

const cur = computed(() => META[style.value])
</script>

<template>
  <Widget title="三种 AE 组合方式对比：E&M / MtE / EtM">
    <p class="widget-note">
      把一个 CPA 安全加密方案 Π<sub>E</sub> 和一个（强）安全 MAC 方案 Π<sub>M</sub> 用独立密钥 (k<sub>E</sub>, k<sub>M</sub>) 组合起来，顺序不同，安全性天差地别。
    </p>
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: style === 'eam' }" @click="style = 'eam'">E&amp;M（加密与认证）</button>
        <button :class="{ on: style === 'mte' }" @click="style = 'mte'">MtE（先认证后加密）</button>
        <button :class="{ on: style === 'etm' }" @click="style = 'etm'">EtM（先加密后认证 ★）</button>
      </div>
    </div>

    <!-- 动态 SVG 架构图 -->
    <svg viewBox="0 0 700 205" style="width:100%;height:auto;display:block;margin:8px 0">
      <defs>
        <marker id="l07ae-a" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <path d="M0,0 L7,3.5 L0,7 z" style="fill:var(--ink-3)" />
        </marker>
      </defs>
      <!-- 发送端与接收端分框 -->
      <rect x="8" y="8" width="325" height="188" rx="10" style="fill:var(--vp-c-bg);stroke:var(--line);stroke-width:1.3" />
      <text x="20" y="28" font-size="12.5" font-weight="700" style="fill:var(--ink-2)">发送端（独立密钥 k_E, k_M）</text>
      <rect x="367" y="8" width="325" height="188" rx="10" style="fill:var(--vp-c-bg);stroke:var(--line);stroke-width:1.3" />
      <text x="379" y="28" font-size="12.5" font-weight="700" style="fill:var(--ink-2)">接收端（处理收到的数据）</text>

      <!-- E&M 图 -->
      <template v-if="style === 'eam'">
        <rect x="24" y="84" width="42" height="36" rx="6" style="fill:var(--bg2);stroke:var(--line)" />
        <text x="45" y="107" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--ink)">m</text>
        <path d="M66,96 L112,68" fill="none" style="stroke:var(--prin);stroke-width:1.5" marker-end="url(#l07ae-a)" />
        <path d="M66,108 L112,138" fill="none" style="stroke:var(--warn);stroke-width:1.5" marker-end="url(#l07ae-a)" />
        <rect x="114" y="48" width="102" height="38" rx="7" style="fill:var(--prin-bg);stroke:var(--prin);stroke-width:1.5" />
        <text x="165" y="72" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--prin)">Enc_{kE}(m)</text>
        <rect x="114" y="120" width="102" height="38" rx="7" style="fill:var(--warn-bg);stroke:var(--warn);stroke-width:1.5" />
        <text x="165" y="144" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--warn)">Mac_{kM}(m)</text>
        <line x1="216" y1="67" x2="262" y2="95" style="stroke:var(--prin);stroke-width:1.5" marker-end="url(#l07ae-a)" />
        <line x1="216" y1="139" x2="262" y2="112" style="stroke:var(--warn);stroke-width:1.5" marker-end="url(#l07ae-a)" />
        <rect x="264" y="84" width="54" height="38" rx="7" style="fill:var(--accent-soft);stroke:var(--accent)" />
        <text x="291" y="108" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--accent)">(c, t)</text>
        <!-- 中间信道 -->
        <line x1="333" y1="103" x2="365" y2="103" style="stroke:var(--ink-3);stroke-width:1.6" marker-end="url(#l07ae-a)" />
        <!-- 接收端 -->
        <rect x="384" y="54" width="98" height="38" rx="7" style="fill:var(--prin-bg);stroke:var(--prin)" />
        <text x="433" y="78" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--prin)">① Dec_{kE}(c)→m</text>
        <line x1="482" y1="73" x2="518" y2="73" style="stroke:var(--ink-3);stroke-width:1.4" marker-end="url(#l07ae-a)" />
        <rect x="520" y="54" width="102" height="38" rx="7" style="fill:var(--warn-bg);stroke:var(--warn)" />
        <text x="571" y="78" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--warn)">② Vrfy(m, t)</text>
        <line x1="571" y1="92" x2="571" y2="128" style="stroke:var(--ink-3);stroke-width:1.4" marker-end="url(#l07ae-a)" />
        <text x="530" y="150" text-anchor="middle" font-size="12" style="fill:var(--warn)">⚠ 标签 t 直接由明文算出，可能泄露明文信息</text>
      </template>

      <!-- MtE 图 -->
      <template v-else-if="style === 'mte'">
        <rect x="20" y="84" width="38" height="36" rx="6" style="fill:var(--bg2);stroke:var(--line)" />
        <text x="39" y="107" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--ink)">m</text>
        <line x1="58" y1="102" x2="86" y2="102" style="stroke:var(--ink-3);stroke-width:1.4" marker-end="url(#l07ae-a)" />
        <rect x="88" y="78" width="96" height="48" rx="7" style="fill:var(--prin-bg);stroke:var(--prin)" />
        <text x="136" y="99" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--prin)">① Mac_{kM}(m)</text>
        <text x="136" y="116" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">得 m ‖ t</text>
        <line x1="184" y1="102" x2="212" y2="102" style="stroke:var(--ink-3);stroke-width:1.4" marker-end="url(#l07ae-a)" />
        <rect x="214" y="78" width="104" height="48" rx="7" style="fill:var(--warn-bg);stroke:var(--warn)" />
        <text x="266" y="99" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--warn)">② Enc_{kE}(m‖t)</text>
        <text x="266" y="116" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">输出 c</text>
        <line x1="333" y1="102" x2="365" y2="102" style="stroke:var(--ink-3);stroke-width:1.6" marker-end="url(#l07ae-a)" />
        <!-- 接收端 -->
        <rect x="382" y="54" width="112" height="42" rx="7" style="fill:var(--warn-bg);stroke:var(--warn);stroke-width:1.8" />
        <text x="438" y="73" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--warn)">① 被迫先解密 c</text>
        <text x="438" y="89" text-anchor="middle" font-size="10.5" style="fill:var(--ink-2)">可能触发填充错误!</text>
        <line x1="494" y1="75" x2="526" y2="75" style="stroke:var(--ink-3);stroke-width:1.4" marker-end="url(#l07ae-a)" />
        <rect x="528" y="54" width="110" height="42" rx="7" style="fill:var(--prin-bg);stroke:var(--prin)" />
        <text x="583" y="73" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--prin)">② 再 Vrfy(m, t)</text>
        <text x="583" y="89" text-anchor="middle" font-size="10.5" style="fill:var(--ink-2)">决定输出 m 或 ⊥</text>
        <text x="530" y="148" text-anchor="middle" font-size="12" style="fill:var(--warn)">⚠ 密文未认证 → Padding Oracle / POODLE / Lucky 13</text>
      </template>

      <!-- EtM 图 -->
      <template v-else>
        <rect x="20" y="84" width="38" height="36" rx="6" style="fill:var(--bg2);stroke:var(--line)" />
        <text x="39" y="107" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--ink)">m</text>
        <line x1="58" y1="102" x2="86" y2="102" style="stroke:var(--ink-3);stroke-width:1.4" marker-end="url(#l07ae-a)" />
        <rect x="88" y="78" width="96" height="48" rx="7" style="fill:var(--prin-bg);stroke:var(--prin)" />
        <text x="136" y="99" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--prin)">① Enc_{kE}(m)</text>
        <text x="136" y="116" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">得密文 c</text>
        <line x1="184" y1="102" x2="212" y2="102" style="stroke:var(--ink-3);stroke-width:1.4" marker-end="url(#l07ae-a)" />
        <rect x="214" y="78" width="104" height="48" rx="7" style="fill:var(--ex-bg);stroke:var(--ex);stroke-width:1.6" />
        <text x="266" y="99" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--ex)">② Mac_{kM}(c)</text>
        <text x="266" y="116" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">输出 ⟨c, t⟩</text>
        <line x1="333" y1="102" x2="365" y2="102" style="stroke:var(--ex);stroke-width:1.8" marker-end="url(#l07ae-a)" />
        <!-- 接收端 -->
        <rect x="382" y="52" width="114" height="44" rx="7" style="fill:var(--ex-bg);stroke:var(--ex);stroke-width:1.8" />
        <text x="439" y="71" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--ex)">① 先 Vrfy(c, t)</text>
        <text x="439" y="87" text-anchor="middle" font-size="10.5" style="fill:var(--ink-2)">失败直接输出 ⊥</text>
        <line x1="496" y1="74" x2="532" y2="74" style="stroke:var(--ex);stroke-width:1.6" marker-end="url(#l07ae-a)" />
        <text x="514" y="68" text-anchor="middle" font-size="10.5" style="fill:var(--ex)">=1</text>
        <rect x="534" y="52" width="106" height="44" rx="7" style="fill:var(--prin-bg);stroke:var(--prin)" />
        <text x="587" y="71" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--prin)">② Dec_{kE}(c)</text>
        <text x="587" y="87" text-anchor="middle" font-size="10.5" style="fill:var(--ink-2)">安全恢复 m</text>
        <text x="530" y="148" text-anchor="middle" font-size="12" font-weight="600" style="fill:var(--ex)">✓ 恶意篡改在验签阶段即被拦截，绝不触碰解密器</text>
      </template>
    </svg>

    <div class="ctrl">
      <label style="flex:1">待发送明文 m <input v-model="msg" type="text" maxlength="20" style="flex:1" /></label>
      <label><input v-model="sendTwice" type="checkbox" /> 连续发送 2 次同一明文</label>
      <label><input v-model="tampered" type="checkbox" /> 敌手篡改密文 1 位</label>
    </div>

    <div class="out prose">
      <div><b>{{ cur.name }}</b> <span class="muted">({{ cur.en }})</span> · <code>{{ cur.formula }}</code></div>
      <div style="margin-top:6px">
        <template v-if="style === 'eam'">
          <div>第 1 次发出：<code>c₁ = {{ c1Hex }}</code>，<code>t₁ = {{ tagM }}</code></div>
          <div v-if="sendTwice">
            第 2 次发出：<code>c₂ = {{ c2Hex }}</code>，<code>t₂ = {{ tagM }}</code>
            → <b class="bad-c">t₁ = t₂ 完全相同！确定性 MAC 直接暴露两次发了相同明文，破坏 CPA 安全。</b>
          </div>
          <div v-if="tampered">
            篡改密文后：接收端仍会先运行 <code>Dec(c′)</code>，再做 <code>Vrfy</code> 报错。
          </div>
        </template>
        <template v-else-if="style === 'mte'">
          <div>第 1 次发出：<code>c₁ = {{ mteC1 }}</code>（标签 <code>{{ tagM }}</code> 藏在密文内部）</div>
          <div v-if="sendTwice">
            第 2 次发出：<code>c₂ = {{ mteC2 }}</code>（每次密文都不同，看似看不出重复）
          </div>
          <div v-if="tampered">
            篡改密文 <code>c₁′</code> 发给接收端 →
            <b class="bad-c">接收端在验签前必须先解密 c₁′！若底层使用 CBC+PKCS#7 填充，解密去填充失败会比 MAC 校验更早报错，暴露 Padding Oracle！</b>
          </div>
        </template>
        <template v-else>
          <div>第 1 次发出：<code>⟨c₁ = {{ c1Hex }}, t₁ = {{ tagC1 }}⟩</code></div>
          <div v-if="sendTwice">
            第 2 次发出：<code>⟨c₂ = {{ c2Hex }}, t₂ = {{ tagC2 }}⟩</code>
            → <b class="ok-c">c₂ 与 t₂ 均全新随机化，看不出两次明文相同！</b>
          </div>
          <div v-if="tampered">
            篡改密文为 <code>c₁′</code> 发给接收端 →
            <b class="ok-c">接收端第 1 步先算 Vrfy(c₁′, t₁) = 0，直接丢弃并返回 ⊥，根本不调用 Dec！</b>
          </div>
        </template>
      </div>
      <div style="margin-top:8px;padding-top:6px;border-top:1px dashed var(--line)">
        <b :class="cur.safe ? 'ok-c' : 'bad-c'">结论：{{ cur.verdict }}</b> — {{ cur.weakness }}
      </div>
    </div>
  </Widget>
</template>
