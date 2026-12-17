<script setup lang="ts">
import { ref, computed } from 'vue'

type CaseKey = 'ok' | 'mitm' | 'domain' | 'fakeCa'

const mode = ref<CaseKey>('ok')

const CASES: Record<
  CaseKey,
  {
    label: string
    caName: string
    caTrusted: boolean
    certDomain: string
    certPk: string
    sigValid: boolean
    visitDomain: string
    ok: boolean
    summary: string
    detail: string
  }
> = {
  ok: {
    label: '① 正常 HTTPS 访问',
    caName: 'GlobalSign Root CA',
    caTrusted: true,
    certDomain: '*.tmall.com',
    certPk: 'pk_Tmall = 12345678',
    sigValid: true,
    visitDomain: 'www.tmall.com',
    ok: true,
    summary: '证书链验证通过：浏览器确信 pk_Tmall 归属 *.tmall.com',
    detail:
      '浏览器在本地预装的信任根库中找到 GlobalSign Root CA 的公钥 pk_CA；用 pk_CA 验证证书上的签名 σ_CA = Sign(sk_CA, "*.tmall.com || pk_Tmall") 通过，且访问域名 www.tmall.com 匹配 *.tmall.com，建立安全连接。'
  },
  mitm: {
    label: '② 中间人篡改网站公钥',
    caName: 'GlobalSign Root CA',
    caTrusted: true,
    certDomain: '*.tmall.com',
    certPk: 'pk_Mallory = 99999999（已被篡改！）',
    sigValid: false,
    visitDomain: 'www.tmall.com',
    ok: false,
    summary: '验签失败：证书签名与篡改后的公钥不匹配',
    detail:
      '中间人 Mallory 截获证书并把其中的公钥替换成自己的 pk_Mallory，但 Mallory 没有 GlobalSign 的私钥 sk_CA，无法为篡改后的断言重新签名。浏览器用 pk_CA 验签立刻返回 0，阻断连接。'
  },
  domain: {
    label: '③ 盗用别的合法证书',
    caName: 'GlobalSign Root CA',
    caTrusted: true,
    certDomain: 'evil.com',
    certPk: 'pk_Evil = 55667788',
    sigValid: true,
    visitDomain: 'www.tmall.com',
    ok: false,
    summary: '域名核对失败：证书绑定的是 evil.com 而非 www.tmall.com',
    detail:
      '攻击者合法地向 GlobalSign 申请了自己域名 evil.com 的证书，并把它发给访问 www.tmall.com 的用户。尽管 CA 签名本身有效，但证书声明的身份（evil.com）与用户地址栏不符，浏览器立刻拦截。'
  },
  fakeCa: {
    label: '④ 伪造自签名野鸡 CA',
    caName: 'Mallory Fake CA',
    caTrusted: false,
    certDomain: '*.tmall.com',
    certPk: 'pk_Mallory = 99999999',
    sigValid: true,
    visitDomain: 'www.tmall.com',
    ok: false,
    summary: '信任锚缺失：签发机构不在浏览器预装的受信任 CA 列表中',
    detail:
      'Mallory 自己搭建一个“Mallory Fake CA”并给自己签发 *.tmall.com 证书。即使签名自洽，但操作系统和浏览器厂商并未预装 Mallory Fake CA 的根证书，信任链无法锚定到可信根，弹出严重安全警告。'
  }
}

const cur = computed(() => CASES[mode.value])
</script>

<template>
  <Widget title="PKI 证书信任链验证模拟器：CA 如何防止公钥被调包">
    <p class="widget-note">
      公钥加密和数字签名都依赖“你拿到的公钥真的是对方的”。切换以下四种场景，观察浏览器如何借助预装根 CA 与数字签名完成公钥认证。
    </p>

    <div class="ctrl">
      <div class="seg">
        <button v-for="(val, key) in CASES" :key="key" :class="{ on: mode === key }" @click="mode = key as CaseKey">
          {{ val.label }}
        </button>
      </div>
    </div>

    <svg viewBox="0 0 700 205" style="width:100%;height:auto;display:block;margin:10px 0">
      <defs>
        <marker id="l13pki-a" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" style="fill:var(--ink-3)" />
        </marker>
      </defs>

      <!-- Step 1: 根 CA -->
      <rect
        x="14"
        y="16"
        width="196"
        height="168"
        rx="10"
        :style="{
          fill: cur.caTrusted ? 'var(--prin-bg)' : 'var(--warn-bg)',
          stroke: cur.caTrusted ? 'var(--prin)' : 'var(--warn)'
        }"
        stroke-width="1.8"
      />
      <text x="112" y="42" text-anchor="middle" font-size="13.5" font-weight="700" :style="{ fill: cur.caTrusted ? 'var(--prin)' : 'var(--warn)' }">
        1. 证书颁发机构 (CA)
      </text>
      <text x="112" y="68" text-anchor="middle" font-size="12" font-weight="600" style="fill:var(--ink)">{{ cur.caName }}</text>
      <text x="112" y="92" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">持有 CA 私钥 sk_CA</text>
      <text x="112" y="114" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">用 sk_CA 签署断言生成证书</text>
      <rect x="28" y="132" width="168" height="36" rx="6" style="fill:var(--vp-c-bg);stroke:var(--line)" />
      <text x="112" y="154" text-anchor="middle" font-size="11.5" font-weight="700" :style="{ fill: cur.caTrusted ? 'var(--ex)' : 'var(--warn)' }">
        {{ cur.caTrusted ? '✓ 浏览器预装信任根' : '✗ 不在系统信任根库' }}
      </text>

      <!-- Arrow 1 -->
      <line x1="212" y1="100" x2="250" y2="100" style="stroke:var(--ink-3)" stroke-width="1.6" marker-end="url(#l13pki-a)" />
      <text x="231" y="90" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">签发</text>

      <!-- Step 2: 网站证书 -->
      <rect x="254" y="16" width="212" height="168" rx="10" style="fill:var(--def-bg);stroke:var(--def)" stroke-width="1.6" />
      <text x="360" y="42" text-anchor="middle" font-size="13.5" font-weight="700" style="fill:var(--def)">2. 数字证书 (Certificate)</text>
      <text x="360" y="68" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">绑定域名：{{ cur.certDomain }}</text>
      <text x="360" y="92" text-anchor="middle" font-size="11" :style="{ fill: mode === 'mitm' ? 'var(--warn)' : 'var(--ink-2)' }">
        {{ cur.certPk }}
      </text>
      <text x="360" y="116" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">签发者：{{ cur.caName }}</text>
      <rect x="268" y="132" width="184" height="36" rx="6" style="fill:var(--vp-c-bg);stroke:var(--line)" />
      <text x="360" y="154" text-anchor="middle" font-size="11" font-weight="600" :style="{ fill: cur.sigValid ? 'var(--ex)' : 'var(--warn)' }">
        {{ cur.sigValid ? 'σ_CA = Sign(sk_CA, 域名‖pk)' : '✗ σ_CA 与篡改后 pk 不匹配' }}
      </text>

      <!-- Arrow 2 -->
      <line x1="468" y1="100" x2="506" y2="100" style="stroke:var(--ink-3)" stroke-width="1.6" marker-end="url(#l13pki-a)" />
      <text x="487" y="90" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">校验</text>

      <!-- Step 3: 浏览器验证 -->
      <rect
        x="510"
        y="16"
        width="176"
        height="168"
        rx="10"
        :style="{
          fill: cur.ok ? 'var(--ex-bg)' : 'var(--warn-bg)',
          stroke: cur.ok ? 'var(--ex)' : 'var(--warn)'
        }"
        stroke-width="1.8"
      />
      <text x="598" y="42" text-anchor="middle" font-size="13.5" font-weight="700" :style="{ fill: cur.ok ? 'var(--ex)' : 'var(--warn)' }">
        3. 用户浏览器
      </text>
      <text x="598" y="68" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">访问：{{ cur.visitDomain }}</text>
      <text x="598" y="90" text-anchor="middle" font-size="11" :style="{ fill: cur.caTrusted ? 'var(--ex)' : 'var(--warn)' }">
        {{ cur.caTrusted ? '✓ 根 CA 受信任' : '✗ 根 CA 不可信' }}
      </text>
      <text x="598" y="110" text-anchor="middle" font-size="11" :style="{ fill: cur.sigValid ? 'var(--ex)' : 'var(--warn)' }">
        {{ cur.sigValid ? '✓ Vrfy(pk_CA, 断言, σ)=1' : '✗ Vrfy 签名验证失败' }}
      </text>
      <text x="598" y="130" text-anchor="middle" font-size="11" :style="{ fill: mode !== 'domain' ? 'var(--ex)' : 'var(--warn)' }">
        {{ mode !== 'domain' ? '✓ 域名匹配证书' : '✗ 域名与证书不符' }}
      </text>
      <text x="598" y="162" text-anchor="middle" font-size="14" font-weight="700" :style="{ fill: cur.ok ? 'var(--ex)' : 'var(--warn)' }">
        {{ cur.ok ? '🔒 认证通过' : '⚠ 拦截警告' }}
      </text>
    </svg>

    <div class="out prose">
      <b :class="cur.ok ? 'ok-c' : 'bad-c'">{{ cur.summary }}</b>：{{ cur.detail }}
    </div>
  </Widget>
</template>
