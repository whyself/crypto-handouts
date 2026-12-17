<script setup lang="ts">
import { ref, computed } from 'vue'
import { DH_GROUPS, modPow, toyEncryptHex, pickInRange } from '../lib/l11'

const grp = DH_GROUPS[1]
const defense = ref<'raw' | 'signed'>('raw')
const x = ref(5)
const y = ref(9)
const xPrime = ref(11)
const yPrime = ref(14)
const step = ref(4)
const aliceMsg = ref('Pay Bob $100')
const forgedMsg = ref('Pay Eve $999')

const hA = computed(() => modPow(grp.g, x.value, grp.p))
const hB = computed(() => modPow(grp.g, y.value, grp.p))
const hMtoB = computed(() => modPow(grp.g, xPrime.value, grp.p))
const hMtoA = computed(() => modPow(grp.g, yPrime.value, grp.p))

const honestK = computed(() => modPow(grp.g, (x.value * y.value) % grp.q, grp.p))
const kAM = computed(() => modPow(hMtoA.value, x.value, grp.p))
const kMB = computed(() => modPow(hMtoB.value, y.value, grp.p))

const cipherAM = computed(() => toyEncryptHex(aliceMsg.value || 'Hi', kAM.value))
const cipherMB = computed(() => toyEncryptHex(forgedMsg.value || 'Hi', kMB.value))

let seed = 43
function randomizeAll() {
  seed += 19
  x.value = pickInRange(2, grp.q - 2, seed)
  y.value = pickInRange(2, grp.q - 2, seed + 7)
  xPrime.value = pickInRange(2, grp.q - 2, seed + 13)
  yPrime.value = pickInRange(2, grp.q - 2, seed + 23)
  step.value = 4
}
</script>

<template>
  <Widget title="主动中间人攻击（MITM）与数字签名证书防御实验室">
    <p class="widget-note">
      群固定为 (p = {{ grp.p }}, q = {{ grp.q }}, g = {{ grp.g }})。切换「裸 DH（无认证）」与「签名证书认证 DH」，对比主动敌手 Mallory 的劫持如何得手又如何被瞬间阻断。
    </p>

    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: defense === 'raw' }" @click="defense = 'raw'">裸 DH（无认证 → MITM 得手）</button>
        <button :class="{ on: defense === 'signed' }" @click="defense = 'signed'">数字签名证书认证 DH（MITM 被阻断）</button>
      </div>
    </div>

    <div v-if="defense === 'raw'">
      <div class="ctrl">
        <label>Alice x = <b>{{ x }}</b><input v-model.number="x" type="range" min="1" :max="grp.q - 1"></label>
        <label>Bob y = <b>{{ y }}</b><input v-model.number="y" type="range" min="1" :max="grp.q - 1"></label>
        <label>Mallory x′ = <b>{{ xPrime }}</b><input v-model.number="xPrime" type="range" min="1" :max="grp.q - 1"></label>
        <label>Mallory y′ = <b>{{ yPrime }}</b><input v-model.number="yPrime" type="range" min="1" :max="grp.q - 1"></label>
        <button class="btn" @click="randomizeAll">随机指数</button>
      </div>

      <div class="ctrl">
        <div class="seg">
          <button :class="{ on: step === 1 }" @click="step = 1">① 截获并替换 h_A</button>
          <button :class="{ on: step === 2 }" @click="step = 2">② 截获并替换 h_B</button>
          <button :class="{ on: step === 3 }" @click="step = 3">③ 密钥分裂</button>
          <button :class="{ on: step === 4 }" @click="step = 4">④ 窃听并篡改密文</button>
        </div>
      </div>

      <svg viewBox="0 0 700 245" style="width:100%;height:auto;display:block;background:var(--vp-c-bg);border:1px solid var(--line);border-radius:10px">
        <defs>
          <marker id="l11m-a" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 z" style="fill:var(--accent)" />
          </marker>
          <marker id="l11m-w" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 z" style="fill:var(--warn)" />
          </marker>
          <marker id="l11m-p" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 z" style="fill:var(--prin)" />
          </marker>
        </defs>

        <!-- Alice -->
        <rect x="14" y="18" width="150" height="208" rx="12" style="fill:var(--paper);stroke:var(--accent);stroke-width:1.6" />
        <text x="89" y="42" text-anchor="middle" font-size="15" font-weight="700" style="fill:var(--accent)">Alice</text>
        <text x="89" y="66" text-anchor="middle" font-size="12" style="fill:var(--ink-2)">私密 x = {{ x }}</text>
        <text x="89" y="86" text-anchor="middle" font-size="12" style="fill:var(--ink)">发 h_A = {{ hA }}</text>
        <text v-if="step >= 2" x="89" y="138" text-anchor="middle" font-size="11.5" style="fill:var(--warn)">收到伪造 {{ hMtoA }}</text>
        <text v-if="step >= 3" x="89" y="176" text-anchor="middle" font-size="12" style="fill:var(--ink-2)">算得密钥：</text>
        <text v-if="step >= 3" x="89" y="200" text-anchor="middle" font-size="15" font-weight="700" style="fill:var(--warn)">k_AM = {{ kAM }}</text>

        <!-- Mallory (MITM) -->
        <rect x="246" y="18" width="208" height="208" rx="12" style="fill:var(--warn-bg);stroke:var(--warn);stroke-width:2" />
        <text x="350" y="42" text-anchor="middle" font-size="15" font-weight="700" style="fill:var(--warn)">中间人 Mallory</text>
        <text x="350" y="64" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">自选 x′={{ xPrime }}, y′={{ yPrime }}</text>
        <text x="350" y="86" text-anchor="middle" font-size="11.5" style="fill:var(--ink)">g^x′={{ hMtoB }} · g^y′={{ hMtoA }}</text>
        <line x1="262" y1="150" x2="438" y2="150" style="stroke:var(--warn);stroke-opacity:0.4;stroke-dasharray:3 3" />
        <text v-if="step >= 3" x="350" y="174" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--warn)">同时掌握两把会话密钥！</text>
        <text v-if="step >= 3" x="350" y="196" text-anchor="middle" font-size="12.5" style="fill:var(--ink)">
          k_AM = {{ kAM }} &nbsp;|&nbsp; k_MB = {{ kMB }}
        </text>
        <text v-if="step >= 3" x="350" y="214" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">
          （无攻击时本应为 g^(xy) = {{ honestK }}）
        </text>

        <!-- Bob -->
        <rect x="536" y="18" width="150" height="208" rx="12" style="fill:var(--paper);stroke:var(--prin);stroke-width:1.6" />
        <text x="611" y="42" text-anchor="middle" font-size="15" font-weight="700" style="fill:var(--prin)">Bob</text>
        <text x="611" y="66" text-anchor="middle" font-size="12" style="fill:var(--ink-2)">私密 y = {{ y }}</text>
        <text v-if="step >= 1" x="611" y="96" text-anchor="middle" font-size="11.5" style="fill:var(--warn)">收到伪造 {{ hMtoB }}</text>
        <text v-if="step >= 2" x="611" y="128" text-anchor="middle" font-size="12" style="fill:var(--ink)">发 h_B = {{ hB }}</text>
        <text v-if="step >= 3" x="611" y="176" text-anchor="middle" font-size="12" style="fill:var(--ink-2)">算得密钥：</text>
        <text v-if="step >= 3" x="611" y="200" text-anchor="middle" font-size="15" font-weight="700" style="fill:var(--warn)">k_MB = {{ kMB }}</text>

        <!-- Step 1 箭头 -->
        <g :opacity="step >= 1 ? 1 : 0.16">
          <line x1="166" y1="84" x2="242" y2="84" style="stroke:var(--accent);stroke-width:2" marker-end="url(#l11m-a)" />
          <text x="204" y="75" text-anchor="middle" font-size="11" style="fill:var(--accent)">g^x={{ hA }}</text>
          <line x1="456" y1="84" x2="532" y2="84" style="stroke:var(--warn);stroke-width:2.2" marker-end="url(#l11m-w)" />
          <text x="494" y="75" text-anchor="middle" font-size="11" font-weight="700" style="fill:var(--warn)">g^x′={{ hMtoB }}</text>
        </g>

        <!-- Step 2 箭头 -->
        <g :opacity="step >= 2 ? 1 : 0.16">
          <line x1="532" y1="128" x2="456" y2="128" style="stroke:var(--prin);stroke-width:2" marker-end="url(#l11m-p)" />
          <text x="494" y="119" text-anchor="middle" font-size="11" style="fill:var(--prin)">g^y={{ hB }}</text>
          <line x1="242" y1="128" x2="166" y2="128" style="stroke:var(--warn);stroke-width:2.2" marker-end="url(#l11m-w)" />
          <text x="204" y="119" text-anchor="middle" font-size="11" font-weight="700" style="fill:var(--warn)">g^y′={{ hMtoA }}</text>
        </g>
      </svg>

      <div v-if="step === 4" style="margin-top:12px">
        <div class="ctrl">
          <label style="flex:1;min-width:200px">
            Alice 发送的原文
            <input v-model="aliceMsg" type="text" style="width:100%">
          </label>
          <label style="flex:1;min-width:200px">
            Mallory 篡改后的伪造明文
            <input v-model="forgedMsg" type="text" style="width:100%">
          </label>
        </div>
        <div class="out prose">
          1. <b>Alice 用 k<sub>AM</sub> = {{ kAM }} 加密</b>发出密文：<code>{{ cipherAM }}</code><br>
          2. <b class="bad-c">Mallory 用 k<sub>AM</sub> = {{ kAM }} 完整解出明文</b>「{{ aliceMsg || 'Hi' }}」，将其篡改为「{{ forgedMsg || 'Hi' }}」，再用 <b>k<sub>MB</sub> = {{ kMB }}</b> 重新加密：<code>{{ cipherMB }}</code><br>
          3. <b>Bob 用 k<sub>MB</sub> = {{ kMB }} 解密成功</b>，读到「{{ forgedMsg || 'Hi' }}」——即使后续采用认证加密也无济于事，因为会话密钥从握手阶段就已被劫持！
        </div>
      </div>

      <div v-else class="out prose" style="margin-top:10px">
        <span v-if="step === 1"><b>① 拦截替换第一轮消息：</b>Alice 发出 h<sub>A</sub> = g<sup>x</sup> = {{ hA }}，被 Mallory 截下；Mallory 自己选 x′ = {{ xPrime }}，把 g<sup>x′</sup> = {{ hMtoB }} 冒充 Alice 发给 Bob。</span>
        <span v-else-if="step === 2"><b>② 拦截替换第二轮消息：</b>Bob 回传 h<sub>B</sub> = g<sup>y</sup> = {{ hB }}，再次被 Mallory 截下；Mallory 另选 y′ = {{ yPrime }}，把 g<sup>y′</sup> = {{ hMtoA }} 冒充 Bob 发给 Alice。</span>
        <span v-else><b>③ 密钥分裂完成：</b>Alice 算出的 k<sub>AM</sub> = (g<sup>y′</sup>)<sup>x</sup> = {{ kAM }} 与 Bob 算出的 k<sub>MB</sub> = (g<sup>x′</sup>)<sup>y</sup> = {{ kMB }} 都在 Mallory 掌控之中！</span>
      </div>
    </div>

    <!-- 防御场景：带数字签名证书的认证 DH -->
    <div v-else>
      <svg viewBox="0 0 700 218" style="width:100%;height:auto;display:block;background:var(--vp-c-bg);border:1px solid var(--line);border-radius:10px">
        <defs>
          <marker id="l11m-ok" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 z" style="fill:var(--ex)" />
          </marker>
          <marker id="l11m-bad" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 z" style="fill:var(--warn)" />
          </marker>
        </defs>

        <!-- Alice -->
        <rect x="14" y="20" width="166" height="178" rx="12" style="fill:var(--paper);stroke:var(--ex);stroke-width:1.8" />
        <text x="97" y="45" text-anchor="middle" font-size="14.5" font-weight="700" style="fill:var(--ex)">Alice（持 CA 证书）</text>
        <text x="97" y="70" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">生成 h_A = g^x = {{ hA }}</text>
        <text x="97" y="92" text-anchor="middle" font-size="11.5" style="fill:var(--ink)">用签名私钥 sk_A 签名：</text>
        <text x="97" y="114" text-anchor="middle" font-size="11.5" font-weight="700" style="fill:var(--ex)">σ_A = Sign(sk_A, h_A)</text>
        <text x="97" y="144" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">附带证书 Cert_A</text>
        <text x="97" y="164" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">（绑定 Alice ↔ pk_A）</text>

        <!-- Mallory -->
        <rect x="252" y="28" width="196" height="162" rx="12" style="fill:var(--warn-bg);stroke:var(--warn);stroke-dasharray:4 3;stroke-width:1.8" />
        <text x="350" y="54" text-anchor="middle" font-size="14.5" font-weight="700" style="fill:var(--warn)">中间人 Mallory 试图篡改</text>
        <text x="350" y="82" text-anchor="middle" font-size="11.5" style="fill:var(--ink)">企图把 h_A 换成 g^x′={{ hMtoB }}</text>
        <text x="350" y="108" text-anchor="middle" font-size="11.5" font-weight="700" style="fill:var(--warn)">但没有 sk_A！无法伪造</text>
        <text x="350" y="128" text-anchor="middle" font-size="11.5" font-weight="700" style="fill:var(--warn)">Sign(sk_A, g^x′)</text>
        <text x="350" y="160" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">改用自己的证书则会暴露身份不是 Alice</text>

        <!-- Bob -->
        <rect x="520" y="20" width="166" height="178" rx="12" style="fill:var(--paper);stroke:var(--prin);stroke-width:1.8" />
        <text x="603" y="45" text-anchor="middle" font-size="14.5" font-weight="700" style="fill:var(--prin)">Bob（验证方）</text>
        <text x="603" y="72" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">① 用 CA 公钥验 Cert_A</text>
        <text x="603" y="94" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">② 提取 Alice 的公钥 pk_A</text>
        <text x="603" y="118" text-anchor="middle" font-size="11.5" style="fill:var(--ink)">③ 验签 Vrfy(pk_A, h̃, σ̃)</text>
        <rect x="536" y="136" width="134" height="44" rx="8" style="fill:var(--ex-bg);stroke:var(--ex)" />
        <text x="603" y="155" text-anchor="middle" font-size="11.5" font-weight="700" style="fill:var(--ex)">篡改必致验签失败！</text>
        <text x="603" y="172" text-anchor="middle" font-size="10.5" style="fill:var(--ink-2)">立即中止握手，MITM 破产</text>

        <!-- 箭头 -->
        <line x1="182" y1="98" x2="248" y2="98" style="stroke:var(--ex);stroke-width:2" marker-end="url(#l11m-ok)" />
        <text x="215" y="88" text-anchor="middle" font-size="10.5" style="fill:var(--ex)">h_A, σ_A</text>
        <line x1="450" y1="98" x2="516" y2="98" style="stroke:var(--warn);stroke-width:2;stroke-dasharray:4 3" marker-end="url(#l11m-bad)" />
        <text x="483" y="88" text-anchor="middle" font-size="10.5" font-weight="700" style="fill:var(--warn)">伪造失败 ✕</text>
      </svg>

      <div class="out prose" style="margin-top:10px;border-color:var(--ex);background:var(--ex-bg)">
        <b class="ok-c">防御核心：数字签名证书提供「身份认证 + 信道认证」</b><br>
        可信认证机构（CA）签发的数字证书将 Alice 的身份与其公钥 pk<sub>A</sub> 牢牢绑定；Alice 用私钥 sk<sub>A</sub> 对自己发出的 DH 临时参数 h<sub>A</sub> 签名，Bob 同样对 h<sub>B</sub> 签名。只要签名方案不可伪造，Mallory 既无法伪造签名替换参数，也无法冒充身份——从而彻底阻断中间人攻击（现代 HTTPS/TLS 1.3 中的签名 ECDHE 正采用这一原理）。
      </div>
    </div>
  </Widget>
</template>
