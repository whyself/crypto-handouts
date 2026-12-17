<script setup lang="ts">
import { ref, computed } from 'vue'
import { modInvBig, modPowBig, toyOracle, toBin, toHex, nextRandInt } from '../lib/l12'

// OAEP 两轮 Feistel 填充/解包与篡改拒绝演示 + PKCS #1 v1.5 格式解剖
const tab = ref<'oaep' | 'pkcs'>('oaep')

// ===== Tab 1: RSA-OAEP 两轮 Feistel（玩具 24-bit 规模）=====
// m: 8 bit, 0^{k1}: 8 bit => 左半部 m||0^{k1} 共 16 bit; r: 8 bit => 右半部 8 bit; 总长 24 bit < N
// 素数 p = 4211, q = 4217 => N = 17757787 > 2^24 = 16777216, φ(N) = 17749360, e = 3, d = 11832907
const OAEP_P = 4211n
const OAEP_Q = 4217n
const OAEP_N = OAEP_P * OAEP_Q // 17757787n
const OAEP_PHI = (OAEP_P - 1n) * (OAEP_Q - 1n)
const OAEP_E = 3n
const OAEP_D = modInvBig(OAEP_E, OAEP_PHI) ?? 11832907n

const msgVal = ref(0x5a) // 8-bit 消息 m（默认 0x5A = 'Z'）
const rVal = ref(0xa7)   // 8-bit 随机数 r
const tamperMask = ref(0) // 对 RSA 密文 c 的异或篡改（0 表示未篡改）
const tick = ref(1)

function freshR() {
  tick.value += 1
  rVal.value = nextRandInt(255, tick.value * 97 + 13) + 1
  tamperMask.value = 0
}

function toggleTamper(bit: number) {
  tamperMask.value = tamperMask.value ^ (1 << bit)
}

const oaep = computed(() => {
  const m = msgVal.value & 0xff
  const r = rVal.value & 0xff
  // 编码：m||0^8（16 bit）
  const mPad = (m << 8) & 0xffff
  const gR = toyOracle(r, 16, 1) // G(r): 16 bit
  const s = (mPad ^ gR) & 0xffff
  const hS = toyOracle(s, 8, 2)  // H(s): 8 bit
  const t = (r ^ hS) & 0xff
  const x = BigInt(((s << 8) | t) >>> 0)
  const c = modPowBig(x, OAEP_E, OAEP_N)

  // 传输过程（可选密文比特篡改）
  const cRecv = (c ^ BigInt(tamperMask.value)) % OAEP_N
  const xDec = Number(modPowBig(cRecv, OAEP_D, OAEP_N))
  const overflow = xDec >= (1 << 24)
  const sDec = (xDec >>> 8) & 0xffff
  const tDec = xDec & 0xff

  // 逆向两轮 Feistel
  const hSDec = toyOracle(sDec, 8, 2)
  const rDec = (tDec ^ hSDec) & 0xff
  const gRDec = toyOracle(rDec, 16, 1)
  const mPadDec = (sDec ^ gRDec) & 0xffff
  const mDec = (mPadDec >>> 8) & 0xff
  const zeroCheck = mPadDec & 0xff
  const valid = !overflow && zeroCheck === 0

  return {
    m, r, mPad, gR, s, hS, t, x, c,
    cRecv, xDec, overflow, sDec, tDec, rDec, mPadDec, mDec, zeroCheck, valid
  }
})

// ===== Tab 2: PKCS #1 v1.5 格式解剖（0x00 || 0x02 || r || 0x00 || m）=====
const pkcsK = ref(16) // 演示字节长 k（真实 RSA-2048 为 k=256 字节）
const pkcsMsg = ref('Hi!')
const pkcsSeed = ref(1)

function refreshPkcsR() {
  pkcsSeed.value += 1
}

const pkcsBlocks = computed(() => {
  const k = pkcsK.value
  const rawBytes: number[] = []
  for (let i = 0; i < pkcsMsg.value.length; i++) {
    rawBytes.push(pkcsMsg.value.charCodeAt(i) & 0xff)
  }
  // 至少留出 0x00, 0x02, 至少 1 字节 r（规范要求 >=8 字节，课件建议 >= k/2）, 0x00
  const maxMsgLen = Math.max(1, k - 4)
  const msgBytes = rawBytes.slice(0, maxMsgLen)
  const rLen = k - 3 - msgBytes.length
  const rBytes: number[] = []
  for (let i = 0; i < rLen; i++) {
    // 严格非 0x00（范围 0x01..0xFF）
    rBytes.push(nextRandInt(255, pkcsSeed.value * 131 + i * 29 + 7) + 1)
  }
  const halfSafe = rLen >= Math.ceil(k / 2)
  return { k, msgBytes, rBytes, rLen, halfSafe, truncated: rawBytes.length > maxMsgLen }
})
</script>

<template>
  <Widget title="Padded RSA 交互实验：RSA-OAEP 两轮 Feistel 与 PKCS #1 v1.5">
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: tab === 'oaep' }" @click="tab = 'oaep'">实验 1：RSA-OAEP 两轮 Feistel 与篡改拒绝</button>
        <button :class="{ on: tab === 'pkcs' }" @click="tab = 'pkcs'">实验 2：PKCS #1 v1.5 字节布局解剖</button>
      </div>
    </div>

    <!-- Tab 1: OAEP -->
    <div v-if="tab === 'oaep'">
      <p class="widget-note">
        OAEP 用两轮 Feistel 网络把消息 <code>m ‖ 0<sup>k₁</sup></code> 与随机串 <code>r</code> 双向混合成 <code>(s, t)</code> 再送入 RSA 模幂。解密后必须检查末尾 <code>k₁</code> 位是否全为 <code>0</code>，否则立即拒绝（输出 <code>⊥</code>）。本演示取 8-bit <code>m</code>、8-bit <code>0<sup>8</sup></code>、8-bit <code>r</code> 与玩具 RSA（N = 17,757,787，e = 3）。
      </p>

      <div class="ctrl">
        <label>消息 m（0–255）
          <input v-model.number="msgVal" type="number" min="0" max="255" style="width:76px" @input="tamperMask = 0">
          <span class="muted">（0x{{ toHex(oaep.m, 2) }}）</span>
        </label>
        <label>随机串 r（0–255）
          <input v-model.number="rVal" type="number" min="0" max="255" style="width:76px" @input="tamperMask = 0">
          <span class="muted">（0x{{ toHex(oaep.r, 2) }}）</span>
        </label>
        <button class="btn" @click="freshR">🎲 换一个随机 r</button>
      </div>

      <!-- 两轮 Feistel SVG 示意图（实时填入当前十六进制值） -->
      <svg viewBox="0 0 650 220" style="width:100%;height:auto;display:block;margin:8px 0">
        <!-- 顶部输入条 -->
        <rect x="30" y="10" width="210" height="32" rx="6" style="fill:var(--def-bg);stroke:var(--def)" />
        <text x="135" y="30" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--def)">m ‖ 0⁸ = 0x{{ toHex(oaep.mPad, 4) }}</text>
        <rect x="240" y="10" width="120" height="32" rx="6" style="fill:var(--prin-bg);stroke:var(--prin)" />
        <text x="300" y="30" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--prin)">r = 0x{{ toHex(oaep.r, 2) }}</text>

        <!-- 第一轮 G(r) -->
        <line x1="135" y1="42" x2="135" y2="70" style="stroke:var(--ink-3);stroke-width:1.5" />
        <line x1="300" y1="42" x2="300" y2="122" style="stroke:var(--ink-3);stroke-width:1.5" />
        <line x1="300" y1="80" x2="255" y2="80" style="stroke:var(--ink-3);stroke-width:1.5" />
        <rect x="180" y="64" width="75" height="32" rx="6" style="fill:var(--vp-c-bg);stroke:var(--accent)" />
        <text x="217" y="84" text-anchor="middle" font-size="11.5" font-weight="700" style="fill:var(--accent)">G(r)={{ toHex(oaep.gR, 4) }}</text>
        <line x1="180" y1="80" x2="147" y2="80" style="stroke:var(--ink-3);stroke-width:1.5" />
        <circle cx="135" cy="80" r="11" style="fill:var(--vp-c-bg);stroke:var(--ink-2)" />
        <text x="135" y="84" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--ink)">⊕</text>

        <!-- s 往下走并接入 H(s) -->
        <line x1="135" y1="91" x2="135" y2="176" style="stroke:var(--ink-3);stroke-width:1.5" />
        <line x1="135" y1="132" x2="180" y2="132" style="stroke:var(--ink-3);stroke-width:1.5" />
        <rect x="180" y="116" width="75" height="32" rx="6" style="fill:var(--vp-c-bg);stroke:var(--ex)" />
        <text x="217" y="136" text-anchor="middle" font-size="11.5" font-weight="700" style="fill:var(--ex)">H(s)={{ toHex(oaep.hS, 2) }}</text>
        <line x1="255" y1="132" x2="288" y2="132" style="stroke:var(--ink-3);stroke-width:1.5" />
        <circle cx="300" cy="132" r="11" style="fill:var(--vp-c-bg);stroke:var(--ink-2)" />
        <text x="300" y="136" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--ink)">⊕</text>
        <line x1="300" y1="143" x2="300" y2="176" style="stroke:var(--ink-3);stroke-width:1.5" />

        <!-- 底部输出 (s, t) -->
        <rect x="30" y="176" width="210" height="32" rx="6" style="fill:var(--accent-soft);stroke:var(--accent)" />
        <text x="135" y="196" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--accent)">s = 0x{{ toHex(oaep.s, 4) }}</text>
        <rect x="240" y="176" width="120" height="32" rx="6" style="fill:var(--ex-bg);stroke:var(--ex)" />
        <text x="300" y="196" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--ex)">t = 0x{{ toHex(oaep.t, 2) }}</text>

        <!-- 右侧 RSA 加密与解密验签盒 -->
        <line x1="360" y1="192" x2="404" y2="192" style="stroke:var(--ink-3);stroke-width:1.5" />
        <line x1="404" y1="192" x2="404" y2="55" style="stroke:var(--ink-3);stroke-width:1.5" />
        <line x1="404" y1="55" x2="424" y2="55" style="stroke:var(--ink-3);stroke-width:1.5" />

        <rect x="424" y="20" width="212" height="68" rx="9" style="fill:var(--vp-c-bg);stroke:var(--line)" />
        <text x="530" y="42" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--ink)">RSA 加密 c = (s‖t)³ mod N</text>
        <text x="530" y="62" text-anchor="middle" font-size="11.5" style="fill:var(--accent)">c = {{ oaep.c.toString() }}</text>
        <text x="530" y="79" text-anchor="middle" font-size="10.5" :style="{ fill: tamperMask ? 'var(--warn)' : 'var(--ink-3)' }">
          {{ tamperMask ? `信道遭篡改 → c′ = ${oaep.cRecv.toString()}` : '信道完好传输（未篡改）' }}
        </text>

        <line x1="530" y1="88" x2="530" y2="114" style="stroke:var(--ink-3);stroke-width:1.5" />

        <rect x="424" y="114" width="212" height="94" rx="9" :style="{ fill: oaep.valid ? 'var(--ex-bg)' : 'var(--warn-bg)', stroke: oaep.valid ? 'var(--ex)' : 'var(--warn)', strokeWidth: 1.5 }" />
        <text x="530" y="136" text-anchor="middle" font-size="12" font-weight="700" :style="{ fill: oaep.valid ? 'var(--ex)' : 'var(--warn)' }">
          {{ oaep.valid ? '✅ 格式校验通过' : '⛔ 格式校验失败 → 输出 ⊥' }}
        </text>
        <text x="530" y="156" text-anchor="middle" font-size="11" style="fill:var(--ink-2)">
          解出 r′ = 0x{{ toHex(oaep.rDec, 2) }}，m′ = 0x{{ toHex(oaep.mDec, 2) }}
        </text>
        <text x="530" y="175" text-anchor="middle" font-size="11" :style="{ fill: oaep.zeroCheck === 0 && !oaep.overflow ? 'var(--ex)' : 'var(--warn)' }">
          末尾 0⁸ 校验位 = {{ toBin(oaep.zeroCheck, 8) }}
        </text>
        <text x="530" y="195" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">
          {{ oaep.valid ? `成功恢复原消息 m = ${oaep.mDec} (0x${toHex(oaep.mDec, 2)})` : '非全零填充，拒绝泄露任何信息！' }}
        </text>
      </svg>

      <div class="ctrl">
        <span style="font-size:13.5px">模拟 CCA 敌手篡改密文：</span>
        <button class="btn" :class="{ primary: (tamperMask & 1) !== 0 }" @click="toggleTamper(0)">翻转密文最低位 (bit 0)</button>
        <button class="btn" :class="{ primary: (tamperMask & 8) !== 0 }" @click="toggleTamper(3)">翻转密文 bit 3</button>
        <button class="btn" @click="tamperMask = 0">恢复原始密文</button>
      </div>

      <p class="widget-note" style="margin:4px 0 0">
        点击任意“翻转密文”按钮，可以看到即使只改 1 比特，RSA 解密 + 两轮 Feistel 雪崩也会把原本的 <code>00000000</code> 校验域彻底打乱，解密器直接返回 <code>⊥</code>，让 CCA 敌手无法构造出有效相关密文！
      </p>
    </div>

    <!-- Tab 2: PKCS #1 v1.5 -->
    <div v-else>
      <p class="widget-note">
        RSA PKCS #1 v1.5 将消息 <code>m</code> 映射为 <code>k</code> 字节块（<code>k</code> 为模数 N 的字节长度）：<code>0x00 ‖ 0x02 ‖ r ‖ 0x00 ‖ m</code>，其中 <code>r</code> 为不含任何 <code>0x00</code> 字节的随机串（确保解码时能唯一识别分隔符 <code>0x00</code>）。
      </p>

      <div class="ctrl">
        <label>演示块长 k（字节）
          <div class="seg">
            <button v-for="sz in [16, 24, 32]" :key="sz" :class="{ on: pkcsK === sz }" @click="pkcsK = sz">{{ sz }} B</button>
          </div>
        </label>
        <label>短消息 m（ASCII）
          <input v-model="pkcsMsg" type="text" size="12" maxlength="20">
        </label>
        <button class="btn primary" @click="refreshPkcsR">🎲 重新采样随机串 r</button>
      </div>

      <div class="pkcs-strip">
        <span class="pbyte head" title="固定前导 0x00（确保整体整数 < N）">00</span>
        <span class="pbyte head" title="加密块类型标识 0x02">02</span>
        <span v-for="(rb, idx) in pkcsBlocks.rBytes" :key="'r' + idx" class="pbyte rand" title="非零随机填充字节 r">
          {{ toHex(rb, 2) }}
        </span>
        <span class="pbyte sep" title="分隔符 0x00（标志 r 结束、m 开始）">00</span>
        <span v-for="(mb, idx) in pkcsBlocks.msgBytes" :key="'m' + idx" class="pbyte msg" title="明文字节 m">
          {{ toHex(mb, 2) }}
        </span>
      </div>

      <div class="stats">
        <div class="stat">
          <b>{{ pkcsBlocks.rLen }} B / {{ pkcsBlocks.k }} B</b>
          <span>随机串 r 长度（全部字节 ∈ 0x01..0xFF）</span>
        </div>
        <div class="stat">
          <b :class="pkcsBlocks.halfSafe ? 'ok-c' : 'bad-c'">{{ pkcsBlocks.halfSafe ? '满足 |r| ≥ k/2' : '警告：|r| < k/2' }}</b>
          <span>{{ pkcsBlocks.halfSafe ? '课件 P86：强制 r 至少占 N 长度一半时可猜想 CPA 安全' : '明文过长压缩了随机串长度！' }}</span>
        </div>
      </div>

      <p class="widget-note" style="margin:4px 0 0">
        图例：<span class="legend-dot head"></span> 固定头部 <code>00 02</code> ·
        <span class="legend-dot rand"></span> 非零随机填充 <code>r</code> ·
        <span class="legend-dot sep"></span> 分隔符 <code>00</code> ·
        <span class="legend-dot msg"></span> 明文 <code>m</code>。
        注意：即使满足 <code>|r| ≥ k/2</code>，也无法仅靠 RSA 假设严格证明 PKCS #1 v1.5 是 CPA 安全的；且因前缀校验易泄露格式错误，它<b>不是</b> CCA 安全的（实际中已被 RSA-OAEP 取代）。
      </p>
    </div>
  </Widget>
</template>

<style scoped>
.ctrl input[type=number] {
  font: 14px var(--vp-font-family-mono); color: var(--ink); background: var(--vp-c-bg);
  border: 1px solid var(--line); border-radius: 8px; padding: 5px 8px;
}
.pkcs-strip {
  display: flex; flex-wrap: wrap; gap: 5px; margin: 12px 0; padding: 10px;
  background: var(--vp-c-bg); border: 1px solid var(--line); border-radius: 8px;
}
.pbyte {
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 28px; height: 28px; padding: 0 4px; border-radius: 5px;
  font: 600 12.5px var(--vp-font-family-mono); border: 1px solid transparent;
}
.pbyte.head, .legend-dot.head { background: var(--prin-bg); color: var(--prin); border-color: var(--prin); }
.pbyte.rand, .legend-dot.rand { background: var(--accent-soft); color: var(--accent); border-color: var(--accent); }
.pbyte.sep, .legend-dot.sep { background: var(--warn-bg); color: var(--warn); border-color: var(--warn); }
.pbyte.msg, .legend-dot.msg { background: var(--ex-bg); color: var(--ex); border-color: var(--ex); }
.legend-dot {
  display: inline-block; width: 10px; height: 10px; border-radius: 3px;
  border: 1px solid transparent; vertical-align: -1px; margin-right: 3px;
}
</style>
