<script setup lang="ts">
import { ref, computed } from 'vue'

// 混合加密与 KEM/DEM 范式：流程图高亮 + 效率/密文膨胀数量级对比
type Mode = 'direct' | 'naive' | 'kem'
const mode = ref<Mode>('kem')
const step = ref(0)
// 明文大小用指数滑块（字节：2^7 = 128B 到 2^23 = 8MB）
const sizeExp = ref(16) // 默认 64 KB

const msgBytes = computed(() => 1 << sizeExp.value)

function fmtBytes(b: number): string {
  if (b < 1024) return `${b} B`
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(b % 1024 === 0 ? 0 : 1)} KB`
  return `${(b / (1024 * 1024)).toFixed(2)} MB`
}

function fmtTime(ms: number): string {
  if (ms < 0.01) return `${(ms * 1000).toFixed(1)} µs`
  if (ms < 1000) return `${ms.toFixed(2)} ms`
  return `${(ms / 1000).toFixed(2)} s`
}

// 典型现代 CPU 工程量级估算（用于教学直观对比 2-3 个数量级差异）：
// RSA-2048 OAEP 单块最大净载 ~190 B，密文 256 B；公钥加密 ~0.08 ms/块，私钥解密 ~1.6 ms/块
// AES-128-GCM 吞吐约 1.5 GB/s（~0.00067 ms/KB），固定开销 28 B（12B IV + 16B Tag）
const metrics = computed(() => {
  const m = msgBytes.value
  const rsaBlocks = Math.ceil(m / 190)
  const rsaDirectEncMs = rsaBlocks * 0.08
  const rsaDirectDecMs = rsaBlocks * 1.6
  const rsaDirectCt = rsaBlocks * 256

  const aesMs = (m / (1024 * 1024)) * 0.65
  const kemEncMs = 0.08 + aesMs
  const kemDecMs = 1.6 + aesMs
  const kemCt = 256 + m + 28

  return {
    rsaBlocks,
    rsaDirectEncMs,
    rsaDirectDecMs,
    rsaDirectCt,
    rsaDirectRatio: rsaDirectCt / m,
    kemEncMs,
    kemDecMs,
    kemCt,
    kemRatio: kemCt / m,
    speedupDec: rsaDirectDecMs / kemDecMs
  }
})

const STEPS: Record<Mode, { title: string; desc: string }[]> = {
  direct: [
    { title: '1. 按公钥上限切块', desc: '将长消息 m 切成 k = ⌈|m|/l⌉ 个短块 m₁,…,m_k（RSA-2048 OAEP 每块仅能装约 190 字节）。' },
    { title: '2. 逐块昂贵公钥运算', desc: '对每一块分别做大整数模幂 Enc_pk(m_i)，计算耗时和总块数线性暴涨，且每块都要附带随机填充导致显著密文膨胀。' },
    { title: '3. 逐块拼接密文（危险！）', desc: '虽然满足 CPA 安全（声明 11.7），但逐块拼接极慢且不再 CCA 安全（块重排攻击）。' }
  ],
  naive: [
    { title: '1. 随机采样对称会话密钥 k', desc: '发送方先均匀随机选一个短对称密钥 k ← {0,1}ⁿ（如 128 bit）。' },
    { title: '2. 公钥仅加密 k，对称加密 m', desc: '算 c ← Enc_pk(k)（只跑一次公钥加密！），同时用高速私钥方案算 c′ ← Enc′_k(m)。' },
    { title: '3. 接收方先解 k 再解 m', desc: '接收方用 sk 解出 k := Dec_sk(c)，再调用高速对称解密 m := Dec′_k(c′)。' }
  ],
  kem: [
    { title: '1. KEM 一步生成 (k, c)', desc: '调用 (c, k) ← Encaps(pk)：不必先生成随机密钥再套公钥加密，而是直接由底层数论结构（如 DH/RSA）原生导出会话密钥 k 及其封装密文 c。' },
    { title: '2. DEM 高速封装任意长明文', desc: '把 k 交给数据封装机制（DEM，如 AES-GCM / 认证加密），算出 c′ ← Enc′_k(m)，总密文为 ⟨c, c′⟩。' },
    { title: '3. Decaps 恢复 k，DEM 解密', desc: '接收方运行 k := Decaps_sk(c) 复原会话密钥，再用 Dec′_k(c′) 恢复 m（若 KEM 与 DEM 各自 CCA 安全，整体即 CCA 安全）。' }
  ]
}

function setMode(m: Mode) {
  mode.value = m
  step.value = 0
}
</script>

<template>
  <Widget title="混合加密与 KEM/DEM 范式：结构流程与效率对比">
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: mode === 'direct' }" @click="setMode('direct')">纯公钥逐块加密</button>
        <button :class="{ on: mode === 'naive' }" @click="setMode('naive')">朴素混合加密（图 3）</button>
        <button :class="{ on: mode === 'kem' }" @click="setMode('kem')">KEM/DEM 范式（图 4）</button>
      </div>
    </div>

    <!-- 流程 SVG -->
    <svg viewBox="0 0 660 156" style="width:100%;height:auto;display:block;margin:8px 0">
      <defs>
        <marker id="l12-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" style="fill:var(--ink-3)" />
        </marker>
      </defs>

      <!-- 模式 1：纯公钥逐块 -->
      <template v-if="mode === 'direct'">
        <rect x="14" y="42" width="118" height="62" rx="8" :style="{ fill: step === 0 ? 'var(--accent-soft)' : 'var(--vp-c-bg)', stroke: step === 0 ? 'var(--accent)' : 'var(--line)', strokeWidth: step === 0 ? 2 : 1 }" />
        <text x="73" y="68" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--ink)">长消息 m</text>
        <text x="73" y="88" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">切为 {{ metrics.rsaBlocks }} 块</text>

        <line x1="132" y1="73" x2="176" y2="73" style="stroke:var(--ink-3);stroke-width:1.5" marker-end="url(#l12-arr)" />

        <rect x="180" y="24" width="210" height="98" rx="10" :style="{ fill: step === 1 ? 'var(--warn-bg)' : 'var(--vp-c-bg)', stroke: step === 1 ? 'var(--warn)' : 'var(--line)', strokeWidth: step === 1 ? 2 : 1 }" />
        <text x="285" y="54" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--warn)">重复调用 Enc_pk(·)</text>
        <text x="285" y="76" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">Enc(m₁), Enc(m₂), …, Enc(m_k)</text>
        <text x="285" y="98" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">公钥运算 × {{ metrics.rsaBlocks }} 次（极慢！）</text>

        <line x1="390" y1="73" x2="434" y2="73" style="stroke:var(--ink-3);stroke-width:1.5" marker-end="url(#l12-arr)" />

        <rect x="438" y="34" width="206" height="78" rx="8" :style="{ fill: step === 2 ? 'var(--warn-bg)' : 'var(--vp-c-bg)', stroke: step === 2 ? 'var(--warn)' : 'var(--line)', strokeWidth: step === 2 ? 2 : 1 }" />
        <text x="541" y="64" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--ink)">密文 (c₁, …, c_k)</text>
        <text x="541" y="86" text-anchor="middle" font-size="11.5" style="fill:var(--warn)">膨胀率 {{ metrics.rsaDirectRatio.toFixed(2) }}× · 非 CCA 安全</text>
      </template>

      <!-- 模式 2：朴素混合加密 -->
      <template v-else-if="mode === 'naive'">
        <rect x="14" y="14" width="120" height="44" rx="8" :style="{ fill: step === 0 ? 'var(--accent-soft)' : 'var(--vp-c-bg)', stroke: step === 0 ? 'var(--accent)' : 'var(--line)', strokeWidth: step === 0 ? 2 : 1 }" />
        <text x="74" y="40" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--ink)">随机密钥 k</text>

        <rect x="14" y="94" width="120" height="44" rx="8" style="fill:var(--vp-c-bg);stroke:var(--line)" />
        <text x="74" y="120" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--ink)">任意长明文 m</text>

        <line x1="134" y1="36" x2="188" y2="36" style="stroke:var(--ink-3);stroke-width:1.5" marker-end="url(#l12-arr)" />
        <path d="M 156 36 L 156 106 L 188 106" fill="none" style="stroke:var(--ink-3);stroke-width:1.5" marker-end="url(#l12-arr)" />
        <line x1="134" y1="122" x2="188" y2="122" style="stroke:var(--ink-3);stroke-width:1.5" marker-end="url(#l12-arr)" />

        <rect x="192" y="12" width="176" height="52" rx="9" :style="{ fill: step === 1 ? 'var(--def-bg)' : 'var(--vp-c-bg)', stroke: step === 1 ? 'var(--def)' : 'var(--line)', strokeWidth: step === 1 ? 2 : 1 }" />
        <text x="280" y="34" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--def)">公钥 Enc_pk(k)</text>
        <text x="280" y="52" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">只运行 1 次（封装短密钥）</text>

        <rect x="192" y="88" width="176" height="52" rx="9" :style="{ fill: step === 1 ? 'var(--ex-bg)' : 'var(--vp-c-bg)', stroke: step === 1 ? 'var(--ex)' : 'var(--line)', strokeWidth: step === 1 ? 2 : 1 }" />
        <text x="280" y="110" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--ex)">私钥 Enc′_k(m)</text>
        <text x="280" y="128" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">高速加密全部数据</text>

        <line x1="368" y1="38" x2="430" y2="62" style="stroke:var(--ink-3);stroke-width:1.5" marker-end="url(#l12-arr)" />
        <line x1="368" y1="114" x2="430" y2="90" style="stroke:var(--ink-3);stroke-width:1.5" marker-end="url(#l12-arr)" />

        <rect x="434" y="38" width="210" height="76" rx="10" :style="{ fill: step === 2 ? 'var(--prin-bg)' : 'var(--vp-c-bg)', stroke: step === 2 ? 'var(--prin)' : 'var(--line)', strokeWidth: step === 2 ? 2 : 1 }" />
        <text x="539" y="66" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--prin)">密文 ⟨c, c′⟩</text>
        <text x="539" y="86" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">解 c 得 k → 解 c′ 得 m</text>
        <text x="539" y="103" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">额外开销恒为常数（284 B）</text>
      </template>

      <!-- 模式 3：KEM / DEM -->
      <template v-else>
        <rect x="14" y="46" width="84" height="50" rx="8" style="fill:var(--vp-c-bg);stroke:var(--line)" />
        <text x="56" y="76" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--ink)">公钥 pk</text>

        <line x1="98" y1="71" x2="132" y2="71" style="stroke:var(--ink-3);stroke-width:1.5" marker-end="url(#l12-arr)" />

        <rect x="136" y="28" width="154" height="86" rx="10" :style="{ fill: step === 0 ? 'var(--def-bg)' : 'var(--vp-c-bg)', stroke: step === 0 ? 'var(--def)' : 'var(--line)', strokeWidth: step === 0 ? 2 : 1 }" />
        <text x="213" y="56" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--def)">KEM: Encaps(pk)</text>
        <text x="213" y="76" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">直接产出 (c, k)</text>
        <text x="213" y="96" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">无需随机明文填充</text>

        <!-- k 传给 DEM -->
        <line x1="290" y1="62" x2="348" y2="62" style="stroke:var(--accent);stroke-width:1.8" marker-end="url(#l12-arr)" />
        <text x="319" y="54" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--accent)">k</text>
        <!-- c 向下输出 -->
        <path d="M 213 114 L 213 138 L 538 138 L 538 114" fill="none" style="stroke:var(--ink-3);stroke-width:1.4;stroke-dasharray:4 3" marker-end="url(#l12-arr)" />
        <text x="370" y="133" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">密钥封装密文 c</text>

        <!-- m 从上方进入 DEM -->
        <text x="424" y="16" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--ink)">明文 m（{{ fmtBytes(msgBytes) }}）</text>
        <line x1="424" y1="21" x2="424" y2="38" style="stroke:var(--ink-3);stroke-width:1.5" marker-end="url(#l12-arr)" />

        <rect x="352" y="40" width="144" height="72" rx="10" :style="{ fill: step === 1 ? 'var(--ex-bg)' : 'var(--vp-c-bg)', stroke: step === 1 ? 'var(--ex)' : 'var(--line)', strokeWidth: step === 1 ? 2 : 1 }" />
        <text x="424" y="68" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--ex)">DEM: Enc′_k(m)</text>
        <text x="424" y="90" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">高速对称认证加密</text>

        <line x1="496" y1="76" x2="526" y2="76" style="stroke:var(--ink-3);stroke-width:1.5" marker-end="url(#l12-arr)" />

        <rect x="530" y="42" width="116" height="68" rx="10" :style="{ fill: step === 2 ? 'var(--prin-bg)' : 'var(--vp-c-bg)', stroke: step === 2 ? 'var(--prin)' : 'var(--line)', strokeWidth: step === 2 ? 2 : 1 }" />
        <text x="588" y="68" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--prin)">⟨c, c′⟩</text>
        <text x="588" y="88" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">Decaps + Dec′</text>
      </template>
    </svg>

    <div class="ctrl">
      <div class="seg">
        <button v-for="(s, i) in STEPS[mode]" :key="i" :class="{ on: step === i }" @click="step = i">
          步骤 {{ i + 1 }}
        </button>
      </div>
      <span class="widget-note" style="margin:0;flex:1"><b>{{ STEPS[mode][step].title }}</b>：{{ STEPS[mode][step].desc }}</span>
    </div>

    <hr style="border:0;border-top:1px solid var(--line);margin:14px 0">

    <div class="ctrl">
      <label>拖动调节待加密文件大小：<b>{{ fmtBytes(msgBytes) }}</b>
        <input v-model.number="sizeExp" type="range" min="7" max="23" step="1">
      </label>
    </div>

    <table class="mini-table">
      <thead>
        <tr>
          <th>方案（RSA-2048 量级参考）</th>
          <th>加密耗时</th>
          <th>解密耗时</th>
          <th>密文总大小</th>
          <th>密文膨胀比</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>纯公钥逐块加密（{{ metrics.rsaBlocks.toLocaleString() }} 块）</td>
          <td class="bad-c">{{ fmtTime(metrics.rsaDirectEncMs) }}</td>
          <td class="bad-c">{{ fmtTime(metrics.rsaDirectDecMs) }}</td>
          <td>{{ fmtBytes(metrics.rsaDirectCt) }}</td>
          <td class="bad-c">{{ metrics.rsaDirectRatio.toFixed(2) }}×</td>
        </tr>
        <tr class="best">
          <td>KEM/DEM 混合加密（1 次 KEM + AES-GCM）</td>
          <td class="ok-c">{{ fmtTime(metrics.kemEncMs) }}</td>
          <td class="ok-c">{{ fmtTime(metrics.kemDecMs) }}</td>
          <td>{{ fmtBytes(metrics.kemCt) }}</td>
          <td class="ok-c">{{ metrics.kemRatio.toFixed(3) }}×</td>
        </tr>
      </tbody>
    </table>

    <p class="widget-note" style="margin:10px 0 0">
      当前文件大小下，KEM/DEM 解密速度约为纯公钥逐块解密的 <b>{{ metrics.speedupDec.toFixed(1) }} 倍</b>；消息越长，混合加密的恒定公钥开销越可忽略，密文膨胀比趋近于 <b>1.000×</b>。
    </p>
  </Widget>
</template>
