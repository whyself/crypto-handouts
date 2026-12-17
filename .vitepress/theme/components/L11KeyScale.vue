<script setup lang="ts">
import { ref, computed } from 'vue'

const n = ref(8)
const mode = ref<'pairwise' | 'static-kdc' | 'online-kdc' | 'pkc'>('pairwise')

const MODES = [
  { id: 'pairwise', name: '两两预共享' },
  { id: 'static-kdc', name: '静态 KDC' },
  { id: 'online-kdc', name: '在线 KDC' },
  { id: 'pkc', name: '公钥密码体系' }
] as const

const pairwiseChannels = computed(() => (n.value * (n.value - 1)) / 2)

// 小规模可视化节点数上限（防止连线过密）
const visN = computed(() => Math.min(n.value, 10))

interface Point { x: number; y: number; label: string }

const nodes = computed<Point[]>(() => {
  const count = visN.value
  const cx = 190
  const cy = 128
  const r = 92
  return Array.from({ length: count }, (_, i) => {
    const ang = -Math.PI / 2 + (2 * Math.PI * i) / count
    return {
      x: cx + r * Math.cos(ang),
      y: cy + r * Math.sin(ang),
      label: `U${i + 1}`
    }
  })
})

const pairwiseEdges = computed(() => {
  const pts = nodes.value
  const list: Array<{ x1: number; y1: number; x2: number; y2: number }> = []
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      list.push({ x1: pts[i].x, y1: pts[i].y, x2: pts[j].x, y2: pts[j].y })
    }
  }
  return list
})

const summary = computed(() => {
  const N = n.value
  const pairs = pairwiseChannels.value
  if (mode.value === 'pairwise') {
    return {
      channels: pairs.toLocaleString(),
      keysPerUser: (N - 1).toLocaleString(),
      totalSecrets: pairs.toLocaleString(),
      channelKind: '事前保密且认证信道',
      verdict: `N = ${N} 时需建立 ${pairs.toLocaleString()} 条两两安全信道，每人保管 ${(N - 1).toLocaleString()} 把长期密钥——规模呈 O(N²) 爆炸，新成员加入需与所有老成员重新握手。`,
      bad: true
    }
  }
  if (mode.value === 'static-kdc') {
    return {
      channels: N.toLocaleString(),
      keysPerUser: (N - 1).toLocaleString(),
      totalSecrets: pairs.toLocaleString(),
      channelKind: '每人 ↔ KDC 安全信道',
      verdict: `引入静态 KDC 后，事前安全信道数从 O(N²) 降至 ${N.toLocaleString()} 条；但 KDC 仍一次性下发所有两两密钥，每人还是得保管 ${(N - 1).toLocaleString()} 把秘密密钥，存储管理难题未解。`,
      bad: true
    }
  }
  if (mode.value === 'online-kdc') {
    return {
      channels: N.toLocaleString(),
      keysPerUser: '1（长期）+ 临时会话密钥',
      totalSecrets: N.toLocaleString(),
      channelKind: '每人 ↔ KDC 安全信道',
      verdict: `在线 KDC 按需签发短期会话密钥，每人只需保存 1 把与 KDC 共享的长期密钥！但 KDC 成为高价值攻击目标与单点故障，且仍需事前安全信道与全局可信第三方。`,
      bad: false
    }
  }
  return {
    channels: '0（仅需公开认证信道）',
    keysPerUser: '1（个人私钥）',
    totalSecrets: N.toLocaleString(),
    channelKind: '公开但经认证信道',
    verdict: `公钥密码彻底摆脱事前保密信道与在线 KDC：每人仅保管 1 把私钥并公开公钥；素未谋面的两方在开放网络（如互联网）上也能直接建立安全通信。`,
    bad: false
  }
})
</script>

<template>
  <Widget title="多方通信密钥管理规模对比：从 O(N²) 爆炸到公钥变革">
    <p class="widget-note">拖动人数滑块或切换四种架构，对比「事前安全信道数」与「单用户长期密钥存储量」随网络规模 N 的增长差异。</p>

    <div class="ctrl">
      <div class="seg">
        <button
          v-for="m in MODES"
          :key="m.id"
          :class="{ on: mode === m.id }"
          @click="mode = m.id"
        >
          {{ m.name }}
        </button>
      </div>
    </div>

    <div class="ctrl">
      <label>
        通信参与方数量 N = <b>{{ n }}</b>
        <input v-model.number="n" type="range" min="3" max="1000" step="1">
      </label>
      <button class="btn" @click="n = 6">N = 6</button>
      <button class="btn" @click="n = 10">N = 10</button>
      <button class="btn" @click="n = 100">N = 100</button>
      <button class="btn" @click="n = 1000">N = 1000</button>
    </div>

    <div class="l11-grid">
      <div class="l11-svg-wrap">
        <svg viewBox="0 0 380 256" style="width:100%;height:auto;display:block">
          <!-- 两两连线 -->
          <g v-if="mode === 'pairwise'">
            <line
              v-for="(e, idx) in pairwiseEdges"
              :key="idx"
              :x1="e.x1" :y1="e.y1" :x2="e.x2" :y2="e.y2"
              style="stroke:var(--warn);stroke-opacity:0.45;stroke-width:1.4"
            />
          </g>

          <!-- KDC 中心星型连线 -->
          <g v-if="mode === 'static-kdc' || mode === 'online-kdc'">
            <line
              v-for="(pt, idx) in nodes"
              :key="idx"
              x1="190" y1="128" :x2="pt.x" :y2="pt.y"
              :style="{
                stroke: mode === 'online-kdc' ? 'var(--prin)' : 'var(--accent)',
                strokeWidth: 1.8,
                strokeDasharray: mode === 'online-kdc' ? '5 3' : 'none'
              }"
            />
            <rect
              x="160" y="109" width="60" height="38" rx="8"
              style="fill:var(--prin-bg);stroke:var(--prin);stroke-width:2"
            />
            <text x="190" y="133" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--prin)">KDC</text>
          </g>

          <!-- 公钥模式：公开公告栏/目录 -->
          <g v-if="mode === 'pkc'">
            <line
              v-for="(pt, idx) in nodes"
              :key="idx"
              x1="190" y1="128" :x2="pt.x" :y2="pt.y"
              style="stroke:var(--ex);stroke-width:1.4;stroke-dasharray:3 4;stroke-opacity:0.75"
            />
            <rect
              x="146" y="108" width="88" height="40" rx="8"
              style="fill:var(--ex-bg);stroke:var(--ex);stroke-width:1.8"
            />
            <text x="190" y="125" text-anchor="middle" font-size="11" font-weight="700" style="fill:var(--ex)">公开认证通道</text>
            <text x="190" y="140" text-anchor="middle" font-size="10" style="fill:var(--ink-2)">发布公钥 pkᵢ</text>
          </g>

          <!-- 用户节点 -->
          <g v-for="(pt, idx) in nodes" :key="idx">
            <circle
              :cx="pt.x" :cy="pt.y" r="15"
              :style="{
                fill: 'var(--paper)',
                stroke: mode === 'pkc' ? 'var(--ex)' : mode === 'pairwise' ? 'var(--warn)' : 'var(--accent)',
                strokeWidth: 1.8
              }"
            />
            <text :x="pt.x" :y="pt.y + 4" text-anchor="middle" font-size="11" font-weight="700" style="fill:var(--ink)">
              {{ pt.label }}
            </text>
          </g>

          <text v-if="n > 10" x="190" y="248" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">
            （示意图仅绘制前 10 个节点，统计数值按实际 N = {{ n }} 精确计算）
          </text>
        </svg>
      </div>

      <div class="l11-info">
        <div class="stats" style="margin-top:0">
          <div class="stat">
            <b :class="summary.bad ? 'bad-c' : 'ok-c'">{{ summary.channels }}</b>
            <span>所需事前安全信道数</span>
          </div>
          <div class="stat">
            <b :class="mode === 'pairwise' || mode === 'static-kdc' ? 'bad-c' : 'ok-c'">{{ summary.keysPerUser }}</b>
            <span>单用户长期秘密密钥数</span>
          </div>
        </div>
        <div class="out prose" style="margin-top:8px">
          <b>信道要求：</b>{{ summary.channelKind }}<br>
          <b>评估结论：</b>{{ summary.verdict }}
        </div>
      </div>
    </div>

    <div style="overflow-x:auto;margin-top:14px">
      <table class="mini-table">
        <thead>
          <tr>
            <th>密钥管理方案</th>
            <th>事前安全信道数</th>
            <th>单用户长期密钥</th>
            <th>需要在线可信第三方</th>
            <th>开放环境首次通信</th>
          </tr>
        </thead>
        <tbody>
          <tr :class="{ best: mode === 'pairwise' }">
            <td>两两预共享密钥</td>
            <td>N(N−1)/2 = {{ pairwiseChannels.toLocaleString() }}</td>
            <td>N−1 = {{ (n - 1).toLocaleString() }}</td>
            <td>否</td>
            <td>不可行</td>
          </tr>
          <tr :class="{ best: mode === 'static-kdc' }">
            <td>静态 KDC 预分发</td>
            <td>N = {{ n.toLocaleString() }}</td>
            <td>N−1 = {{ (n - 1).toLocaleString() }}</td>
            <td>发密钥阶段需要</td>
            <td>不可行</td>
          </tr>
          <tr :class="{ best: mode === 'online-kdc' }">
            <td>在线 KDC（会话密钥）</td>
            <td>N = {{ n.toLocaleString() }}</td>
            <td>1 把长期密钥</td>
            <td>是（单点故障）</td>
            <td>仅限同一 KDC 域内</td>
          </tr>
          <tr :class="{ best: mode === 'pkc' }">
            <td>公钥密码 / DH 结合认证</td>
            <td>0（仅需公开认证信道）</td>
            <td>1 把个人私钥</td>
            <td>无需每次会话在线</td>
            <td>天然适用</td>
          </tr>
        </tbody>
      </table>
    </div>
  </Widget>
</template>

<style scoped>
.l11-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
  gap: 14px;
  align-items: center;
}
.l11-svg-wrap {
  background: var(--vp-c-bg);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 6px;
}
@media (max-width: 680px) {
  .l11-grid { grid-template-columns: 1fr; }
}
</style>
