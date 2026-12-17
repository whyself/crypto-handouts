<script setup lang="ts">
import { ref, computed, onBeforeUnmount } from 'vue'

const step = ref(0)
const view = ref<'normal' | 'eve' | 'kdc-compromised'>('normal')
const playing = ref(false)
let timer: ReturnType<typeof setInterval> | null = null

const STEPS = [
  {
    t: '0. 预置长期密钥',
    d: 'Alice 与 KDC 事前通过安全信道共享长期密钥 k_A；Bob 与 KDC 共享长期密钥 k_B。Alice 与 Bob 之间尚未共享任何密钥。'
  },
  {
    t: '1. Alice 向 KDC 发起请求',
    d: 'Alice 通过普通网络告诉 KDC：“I want to talk to Bob”。注意 Bob 此时完全无需介入，KDC 只需响应一次请求。'
  },
  {
    t: '2. KDC 生成短期会话密钥并打包双票据',
    d: 'KDC 随机采样全新会话密钥 k，分别用 k_A 与 k_B 加密得到 c_A = Enc_{k_A}(k) 和 c_B = Enc_{k_B}(k)，一并发给 Alice（而非亲自去联系 Bob，从而大幅减轻 KDC 负载）。'
  },
  {
    t: '3. Alice 解密并转发 Bob 的加密票据',
    d: 'Alice 用 k_A 解密 c_A 取得 k；她解不开 c_B，直接把“Let\'s talk, Enc_{k_B}(k)”原样转发给 Bob。'
  },
  {
    t: '4. Bob 解密通信并在会话结束后擦除 k',
    d: 'Bob 用 k_B 解密 c_B 得到同一把会话密钥 k，双方开始保密通信。通信结束后，双方务必立即擦除短期密钥 k，避免日后泄露殃及历史通信。'
  }
]

const perspectiveNote = computed(() => {
  if (view.value === 'normal') {
    return '正常视角：每人只需保存 1 把长期密钥（k_A 或 k_B）；KDC 只需和发起方 Alice 通信一次，把转交工作交给 Alice（Needham–Schroeder 模板的核心降载设计）。'
  }
  if (view.value === 'eve') {
    return '窃听者 Eve 视角：Eve 在公开信道上截获了 Enc_{k_A}(k) 与 Enc_{k_B}(k)，但因为不知道 k_A 和 k_B，只要底层私钥加密安全，Eve 无法获取会话密钥 k。'
  }
  return 'KDC 沦陷视角（致命弱点）：由于 KDC 掌握全网所有用户的长期密钥 {k_A, k_B, ...} 且亲自签发所有会话密钥 k，一旦 KDC 被攻破，整个系统的全部通信瞬间彻底瓦解！'
})

function togglePlay() {
  if (playing.value) { stop(); return }
  step.value = 0
  playing.value = true
  timer = setInterval(() => {
    if (step.value >= 4) stop()
    else step.value++
  }, 1500)
}
function stop() {
  playing.value = false
  if (timer) { clearInterval(timer); timer = null }
}
onBeforeUnmount(stop)

const reached = (k: number) => step.value >= k
const active = (k: number) => step.value === k
</script>

<template>
  <Widget title="在线 KDC 与 Needham–Schroeder 密钥分发分步模拟">
    <p class="widget-note">对应原课件图 1：观察 KDC 如何按需生成短期会话密钥、借助“双票据”减轻自身负载，以及切换不同视角审视安全边界。</p>

    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: view === 'normal' }" @click="view = 'normal'">诚实双方视角</button>
        <button :class="{ on: view === 'eve' }" @click="view = 'eve'">窃听者 Eve 视角</button>
        <button :class="{ on: view === 'kdc-compromised' }" @click="view = 'kdc-compromised'">KDC 沦陷视角</button>
      </div>
      <button class="btn primary" @click="togglePlay">{{ playing ? '暂停' : '▶ 播放' }}</button>
      <button class="btn" :disabled="step <= 0" @click="step--">← 上一步</button>
      <button class="btn" :disabled="step >= 4" @click="step++">下一步 →</button>
    </div>

    <svg viewBox="0 0 680 265" style="width:100%;height:auto;display:block;background:var(--vp-c-bg);border:1px solid var(--line);border-radius:10px">
      <defs>
        <marker id="l11k-arr" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" style="fill:var(--ink-2)" />
        </marker>
        <marker id="l11k-acc" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" style="fill:var(--accent)" />
        </marker>
        <marker id="l11k-ex" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" style="fill:var(--ex)" />
        </marker>
      </defs>

      <!-- KDC 节点 -->
      <rect
        x="245" y="16" width="190" height="66" rx="12"
        :style="{
          fill: view === 'kdc-compromised' ? 'var(--warn-bg)' : 'var(--prin-bg)',
          stroke: view === 'kdc-compromised' ? 'var(--warn)' : 'var(--prin)',
          strokeWidth: active(2) || view === 'kdc-compromised' ? 2.4 : 1.6
        }"
      />
      <text x="340" y="42" text-anchor="middle" font-size="15" font-weight="700"
        :style="{ fill: view === 'kdc-compromised' ? 'var(--warn)' : 'var(--prin)' }">
        KDC{{ view === 'kdc-compromised' ? '（已被攻破！）' : '（在线密钥分发中心）' }}
      </text>
      <text x="340" y="64" text-anchor="middle" font-size="12" style="fill:var(--ink-2)">
        持有全网长期密钥：k_A, k_B, ...
      </text>

      <!-- Alice 节点 -->
      <rect
        x="34" y="176" width="175" height="72" rx="12"
        :style="{
          fill: 'var(--paper)',
          stroke: active(1) || active(3) ? 'var(--accent)' : 'var(--ink-2)',
          strokeWidth: active(1) || active(3) ? 2.2 : 1.5
        }"
      />
      <text x="121" y="201" text-anchor="middle" font-size="15" font-weight="700" style="fill:var(--ink)">Alice</text>
      <text x="121" y="220" text-anchor="middle" font-size="12" style="fill:var(--ink-2)">长期密钥：k_A</text>
      <text x="121" y="238" text-anchor="middle" font-size="11.5" font-weight="600"
        :style="{ fill: step === 4 ? 'var(--ink-3)' : 'var(--ex)' }">
        {{ step < 3 ? '会话密钥：尚未获得' : step === 3 ? '已解出短期密钥 k' : '通信完成 → 擦除 k' }}
      </text>

      <!-- Bob 节点 -->
      <rect
        x="471" y="176" width="175" height="72" rx="12"
        :style="{
          fill: 'var(--paper)',
          stroke: active(4) ? 'var(--ex)' : 'var(--ink-2)',
          strokeWidth: active(4) ? 2.2 : 1.5
        }"
      />
      <text x="558" y="201" text-anchor="middle" font-size="15" font-weight="700" style="fill:var(--ink)">Bob</text>
      <text x="558" y="220" text-anchor="middle" font-size="12" style="fill:var(--ink-2)">长期密钥：k_B</text>
      <text x="558" y="238" text-anchor="middle" font-size="11.5" font-weight="600"
        :style="{ fill: step >= 4 ? 'var(--ex)' : 'var(--ink-3)' }">
        {{ step < 4 ? '会话密钥：等待中' : '解出 k → 用毕擦除' }}
      </text>

      <!-- Step 1: Alice -> KDC -->
      <g :opacity="reached(1) ? 1 : 0.16">
        <line x1="138" y1="173" x2="255" y2="85"
          :style="{ stroke: active(1) ? 'var(--accent)' : 'var(--ink-2)', strokeWidth: active(1) ? 2.4 : 1.6 }"
          :marker-end="active(1) ? 'url(#l11k-acc)' : 'url(#l11k-arr)'" />
        <text x="165" y="114" text-anchor="middle" font-size="11.5" font-weight="600" style="fill:var(--accent)">
          ① "I want to talk to Bob"
        </text>
      </g>

      <!-- Step 2: KDC -> Alice -->
      <g :opacity="reached(2) ? 1 : 0.16">
        <line x1="278" y1="86" x2="162" y2="174"
          :style="{ stroke: active(2) ? 'var(--accent)' : 'var(--prin)', strokeWidth: active(2) ? 2.4 : 1.6 }"
          :marker-end="active(2) ? 'url(#l11k-acc)' : 'url(#l11k-arr)'" />
        <text x="275" y="143" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--prin)">
          ② Enc_{k_A}(k),  Enc_{k_B}(k)
        </text>
      </g>

      <!-- Step 3: Alice -> Bob -->
      <g :opacity="reached(3) ? 1 : 0.16">
        <line x1="212" y1="212" x2="466" y2="212"
          :style="{ stroke: active(3) || active(4) ? 'var(--ex)' : 'var(--ink-2)', strokeWidth: active(3) || active(4) ? 2.4 : 1.6 }"
          :marker-end="active(3) || active(4) ? 'url(#l11k-ex)' : 'url(#l11k-arr)'" />
        <text x="340" y="202" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--ex)">
          ③ "Let's talk",  Enc_{k_B}(k)
        </text>
        <text x="340" y="232" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">
          {{ step >= 4 ? '④ 双方持同一会话密钥 k 开展私钥加密通信' : 'Bob 仅凭自己的 k_B 即可拆封票据' }}
        </text>
      </g>

      <!-- Eve 窃听图标 -->
      <g v-if="view === 'eve'">
        <rect x="468" y="34" width="184" height="62" rx="10" style="fill:var(--warn-bg);stroke:var(--warn);stroke-dasharray:4 3" />
        <text x="560" y="57" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--warn)">窃听者 Eve</text>
        <text x="560" y="77" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">看到密文，无 k_A/k_B 无法解出 k</text>
      </g>
    </svg>

    <div class="out prose" style="margin-top:10px">
      <b>{{ STEPS[step].t }}：</b>{{ STEPS[step].d }}
    </div>
    <div class="out prose" style="margin-top:8px" :style="view === 'kdc-compromised' ? 'border-color:var(--warn);background:var(--warn-bg)' : ''">
      {{ perspectiveNote }}
    </div>
  </Widget>
</template>
