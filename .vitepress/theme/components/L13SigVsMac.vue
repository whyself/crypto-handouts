<script setup lang="ts">
import { ref, computed } from 'vue'
import { shortHexHash } from '../lib/l13'

type Mode = 'mac' | 'sig'
type Scenario = 'public' | 'nonrep' | 'tamper'

const mode = ref<Mode>('sig')
const scenario = ref<Scenario>('public')
const msg = ref('Pay Bob 1000 CNY')
const tampered = ref(false)

const aliceSecret = 'sk_Alice_9F3A'
const sharedKey = 'k_AB_7C2E'

const activeMsg = computed(() =>
  scenario.value === 'tamper' && tampered.value ? msg.value + '0' : msg.value
)

const tagOrSig = computed(() => {
  if (mode.value === 'mac') {
    return 'MAC_' + shortHexHash(`${sharedKey}|${msg.value}`)
  }
  return 'SIG_' + shortHexHash(`${aliceSecret}|${msg.value}`)
})

const checkTag = computed(() => {
  if (mode.value === 'mac') {
    return 'MAC_' + shortHexHash(`${sharedKey}|${activeMsg.value}`)
  }
  return 'SIG_' + shortHexHash(`${aliceSecret}|${activeMsg.value}`)
})

const verdict = computed(() => {
  if (scenario.value === 'public') {
    if (mode.value === 'mac') {
      return {
        ok: false,
        title: '第三方无法公开验证（不具备可传递性）',
        detail:
          'Bob 把 (m, t) 转发给外部验证者 Charlie：但 Charlie 没有 Alice 与 Bob 的共享密钥 k，根本算不出正确标签。如果把 k 也告诉 Charlie，Charlie 自己也能冒充 Alice 伪造任意消息的 MAC！'
      }
    }
    return {
      ok: true,
      title: '任何人都可用 pk_Alice 独立验证（公开验证 + 可传递性）',
      detail:
        'Bob 把 (m, σ) 转发给 Charlie、Dave 或任何第三方；他们只需查阅公开的 pk_Alice，运行 Vrfy(pk_Alice, m, σ) 即可确认消息确由 Alice 签署，且拥有 pk_Alice 并不能伪造新签名。'
    }
  }
  if (scenario.value === 'nonrep') {
    if (mode.value === 'mac') {
      return {
        ok: false,
        title: '仲裁失败：Alice 可抵赖（不具备不可否认性）',
        detail:
          'Alice 事后反悔称：“这张欠条是 Bob 用共享密钥 k 自己伪造的！”因为 Alice 和 Bob 拥有完全相同的对称密钥 k，法官无法在数学上区分标签 t 究竟是谁生成的。'
      }
    }
    return {
      ok: true,
      title: '仲裁成立：Alice 无法抵赖（具备不可否认性）',
      detail:
        '假设 Alice 的私钥 sk_Alice 从未泄露，且签名方案安全：Bob 只知道公开密钥 pk_Alice，无法伪造合法签名 σ。法官用 pk_Alice 验证 Vrfy = 1，即可认定必为 Alice 本人签署。'
    }
  }
  const intact = tagOrSig.value === checkTag.value
  return intact
    ? {
        ok: true,
        title: '消息完整，验证通过（1）',
        detail: `当前消息 "${activeMsg.value}" 与原始签署内容完全一致，${mode.value === 'mac' ? 'MAC' : '数字签名'} 校验通过。试着点击「篡改消息」观察变化！`
      }
    : {
        ok: false,
        title: '检测到篡改，验证拒绝（0）',
        detail: `原始消息被改写为 "${activeMsg.value}"，验证端发现凭证不匹配并立即拒绝。MAC 与数字签名都能保证消息完整性。`
      }
})
</script>

<template>
  <Widget title="数字签名 vs 消息认证码（MAC）：三大核心区别互动演练">
    <p class="widget-note">
      切换底层机制与现实场景，观察为什么涉及<b>第三方验证</b>或<b>事后防抵赖</b>时必须使用数字签名，而不能用对称 MAC 替代。
    </p>

    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: mode === 'sig' }" @click="mode = 'sig'">数字签名 (pk / sk)</button>
        <button :class="{ on: mode === 'mac' }" @click="mode = 'mac'">消息认证码 MAC (共享 k)</button>
      </div>
      <div class="seg">
        <button :class="{ on: scenario === 'public' }" @click="scenario = 'public'">① 公开验证与可传递性</button>
        <button :class="{ on: scenario === 'nonrep' }" @click="scenario = 'nonrep'">② 不可否认性（法官仲裁）</button>
        <button :class="{ on: scenario === 'tamper' }" @click="scenario = 'tamper'">③ 篡改检测</button>
      </div>
    </div>

    <div class="ctrl">
      <label>
        原始消息 m：
        <input v-model="msg" type="text" style="width:220px" />
      </label>
      <button v-if="scenario === 'tamper'" class="btn" :class="{ primary: tampered }" @click="tampered = !tampered">
        {{ tampered ? '恢复原始消息' : '在末尾多加一个 0（篡改）' }}
      </button>
    </div>

    <svg viewBox="0 0 700 178" style="width:100%;height:auto;display:block;margin:10px 0">
      <defs>
        <marker id="l13sm-arr" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" style="fill:var(--ink-3)" />
        </marker>
      </defs>

      <!-- Alice -->
      <rect x="14" y="20" width="174" height="134" rx="10" style="fill:var(--def-bg);stroke:var(--def)" stroke-width="1.6" />
      <text x="101" y="45" text-anchor="middle" font-size="13.5" font-weight="700" style="fill:var(--def)">发送者 Alice</text>
      <text x="101" y="70" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">
        {{ mode === 'sig' ? '持有唯一私钥 sk_Alice' : '持有共享密钥 k_AB' }}
      </text>
      <text x="101" y="95" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">
        {{ mode === 'sig' ? 'σ ← Sign(sk_Alice, m)' : 't ← Mac(k_AB, m)' }}
      </text>
      <rect x="28" y="110" width="146" height="30" rx="6" style="fill:var(--vp-c-bg);stroke:var(--line)" />
      <text x="101" y="130" text-anchor="middle" font-size="11.5" font-weight="600" style="fill:var(--ink)">{{ tagOrSig }}</text>

      <!-- Arrow 1 -->
      <line x1="190" y1="87" x2="254" y2="87" style="stroke:var(--ink-3)" stroke-width="1.6" marker-end="url(#l13sm-arr)" />
      <text x="222" y="76" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">
        {{ mode === 'sig' ? '(m, σ)' : '(m, t)' }}
      </text>

      <!-- Bob -->
      <rect x="258" y="20" width="174" height="134" rx="10" style="fill:var(--prin-bg);stroke:var(--prin)" stroke-width="1.6" />
      <text x="345" y="45" text-anchor="middle" font-size="13.5" font-weight="700" style="fill:var(--prin)">接收者 Bob</text>
      <text x="345" y="70" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">
        {{ mode === 'sig' ? '持有公钥 pk_Alice' : '也持有共享密钥 k_AB' }}
      </text>
      <text x="345" y="94" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">
        {{ scenario === 'tamper' ? '直接验证收到内容' : '转交给第三方 / 法官' }}
      </text>
      <text x="345" y="124" text-anchor="middle" font-size="11.5" font-weight="600" :style="{ fill: mode === 'mac' ? 'var(--warn)' : 'var(--ex)' }">
        {{ mode === 'mac' ? '注意：Bob 自己也能算 Mac!' : 'Bob 无法替 Alice 签名' }}
      </text>

      <!-- Arrow 2 -->
      <line x1="434" y1="87" x2="498" y2="87" style="stroke:var(--ink-3)" stroke-width="1.6" marker-end="url(#l13sm-arr)" />
      <text x="466" y="76" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">
        {{ scenario === 'tamper' ? '检验' : '转发举证' }}
      </text>

      <!-- Third party / Judge -->
      <rect
        x="502"
        y="20"
        width="184"
        height="134"
        rx="10"
        :style="{
          fill: verdict.ok ? 'var(--ex-bg)' : 'var(--warn-bg)',
          stroke: verdict.ok ? 'var(--ex)' : 'var(--warn)'
        }"
        stroke-width="1.8"
      />
      <text
        x="594"
        y="45"
        text-anchor="middle"
        font-size="13.5"
        font-weight="700"
        :style="{ fill: verdict.ok ? 'var(--ex)' : 'var(--warn)' }"
      >
        {{ scenario === 'public' ? '第三方 Charlie' : scenario === 'nonrep' ? '仲裁法官 Judge' : '验证算法 Vrfy' }}
      </text>
      <text x="594" y="72" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">
        {{ mode === 'sig' ? '持有公开密钥 pk_Alice' : scenario === 'tamper' ? '持有共享密钥 k_AB' : '不持有 / 无法区分 k_AB' }}
      </text>
      <text
        x="594"
        y="112"
        text-anchor="middle"
        font-size="15"
        font-weight="700"
        :style="{ fill: verdict.ok ? 'var(--ex)' : 'var(--warn)' }"
      >
        {{ verdict.ok ? '✓ 成立 / 通过' : '✗ 失败 / 无法裁定' }}
      </text>
      <text x="594" y="136" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">
        {{ scenario === 'nonrep' ? (mode === 'sig' ? 'Alice 无法赖账' : '谁造的标签分不清') : scenario === 'public' ? (mode === 'sig' ? '可传递任意多人' : '密钥不可共享') : (verdict.ok ? '完整性正常' : '标签/签名不匹配') }}
      </text>
    </svg>

    <div class="out prose" style="margin-bottom:12px">
      <b :class="verdict.ok ? 'ok-c' : 'bad-c'">{{ verdict.title }}</b>：{{ verdict.detail }}
    </div>

    <table class="mini-table">
      <thead>
        <tr>
          <th>比较维度</th>
          <th>消息认证码（MAC）</th>
          <th>数字签名（Digital Signature）</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>密钥体制</td>
          <td>对称体制（收发双方共享秘密密钥 k）</td>
          <td>非对称公钥体制（私钥 sk 签名，公钥 pk 验证）</td>
        </tr>
        <tr>
          <td>公开验证与可传递性</td>
          <td>否（仅持有共享密钥 k 的双方能验证）</td>
          <td>是（任何知道 pk 的人都能验证，可转发给第三方）</td>
        </tr>
        <tr>
          <td>不可否认性</td>
          <td>否（收发双方都能生成合法标签，法官无法分辨）</td>
          <td>是（仅私钥持有人能生成签名，事后无法抵赖）</td>
        </tr>
        <tr>
          <td>计算效率与密钥分发</td>
          <td>极快，但每对通信方需预先建立独立共享密钥</td>
          <td>较慢（可用 Hash-and-Sign 加速），只需分发公开公钥</td>
        </tr>
      </tbody>
    </table>
  </Widget>
</template>
