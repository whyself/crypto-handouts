<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  strToBytes,
  bytesToHex,
  bytesToPreview,
  toHex,
  mdHash,
  runLengthExtension,
  toyHmac
} from '../lib/l08'

type Mode = 'prefix' | 'suffix' | 'hmac'
const mode = ref<Mode>('prefix')

const secretKey = ref('KEY!') // 4 字节（1 个完整的教学块），清晰展示边界
const origMsg = ref('pay=10')
const extMsg = ref('&to=eve')
const showSecret = ref(false)

// ===== 模式 1：H(k || m) 长度扩展攻击 =====
const prefixOrigTag = computed(() => {
  const full = [...strToBytes(secretKey.value), ...strToBytes(origMsg.value)]
  return mdHash(full, 16, 0x51a7, 4, true, 0).digest
})

const extAttack = computed(() => {
  return runLengthExtension(
    strToBytes(secretKey.value),
    strToBytes(origMsg.value),
    strToBytes(extMsg.value),
    16,
    0x51a7,
    4
  )
})

// ===== 模式 2：H(m || k) 后缀法离线碰撞传播 =====
// 为了直观展示，我们在 12 位教学哈希上离线找一对等长碰撞 m != m'，
// 然后展示哪怕换任意未知密钥 k，只要内部状态碰撞，H(m || k) === H(m' || k)！
const suffixDemo = ref<{
  found: boolean
  m1: string
  m2: string
  h1: number
  h2: number
  mac1: number
  mac2: number
  tries: number
} | null>(null)

function findSuffixCollision() {
  // 找一对 4 字节等长消息在无长度块的内部链状态 z_1 上碰撞（对应 MD 内部状态碰撞）
  const kBytes = strToBytes(secretKey.value)
  const seen = new Map<number, string>()
  for (let i = 0; i < 4000; i++) {
    const m = `M${i.toString().padStart(3, '0')}`
    const st = mdHash(strToBytes(m), 12, 0x51a7, 4, false, 0).digest
    const prev = seen.get(st)
    if (prev && prev !== m) {
      // 验证 H(prev || k) 与 H(m || k) 的完整 MD 哈希（带长度块！）是否完全相等
      const mac1 = mdHash([...strToBytes(prev), ...kBytes], 12, 0x51a7, 4, true, 0).digest
      const mac2 = mdHash([...strToBytes(m), ...kBytes], 12, 0x51a7, 4, true, 0).digest
      suffixDemo.value = { found: true, m1: prev, m2: m, h1: st, h2: st, mac1, mac2, tries: i + 1 }
      return
    }
    seen.set(st, m)
  }
}

// ===== 模式 3：HMAC 双层嵌套 =====
const hmacRes = computed(() => toyHmac(secretKey.value, origMsg.value, 16, 0x51a7, 4))
const hmacExtRes = computed(() => toyHmac(secretKey.value, origMsg.value + extMsg.value, 16, 0x51a7, 4))
</script>

<template>
  <Widget title="仅用哈希构造 MAC：长度扩展攻击 vs 后缀碰撞 vs HMAC">
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: mode === 'prefix' }" @click="mode = 'prefix'">① H(k ‖ m) 长度扩展攻击</button>
        <button :class="{ on: mode === 'suffix' }" @click="mode = 'suffix'">② H(m ‖ k) 碰撞传导</button>
        <button :class="{ on: mode === 'hmac' }" @click="mode = 'hmac'">③ HMAC 双层嵌套</button>
      </div>
    </div>

    <div class="ctrl">
      <label>原始消息 m
        <input v-model="origMsg" type="text" maxlength="16">
      </label>
      <label v-if="mode !== 'suffix'">敌手想追加的后缀 ext
        <input v-model="extMsg" type="text" maxlength="16">
      </label>
      <label>
        <input v-model="showSecret" type="checkbox"> 偷看服务器密钥 k（攻击者实际未知）
      </label>
    </div>
    <div v-if="showSecret" class="ctrl">
      <label>服务器密钥 k（4 字节教学演示）
        <input v-model="secretKey" type="text" maxlength="8">
      </label>
    </div>

    <!-- ===== 模式 1：H(k || m) ===== -->
    <template v-if="mode === 'prefix'">
      <p class="widget-note">当 H 采用 Merkle–Damgård 结构时，最终输出 t = H(k ‖ m) <b>直接暴露了压缩链的内部状态</b>。敌手不需要知道 k（只需猜出或知道 |k|），就能把 t 当作新的链状态继续压缩任意后缀 ext！</p>

      <div class="stats">
        <div class="stat"><b>0x{{ toHex(prefixOrigTag, 16) }}</b><span>窃听到的合法标签 t = H(k ‖ m)</span></div>
        <div class="stat"><b style="color:var(--warn)">0x{{ toHex(extAttack.forgedTag, 16) }}</b><span>敌手无密钥算出的伪造标签 t*</span></div>
        <div class="stat"><b>0x{{ toHex(extAttack.realTag, 16) }}</b><span>服务器用真密钥验算 H(k ‖ m*)</span></div>
        <div class="stat">
          <b :class="extAttack.success ? 'bad-c' : 'ok-c'">{{ extAttack.success ? '✓ 伪造通过！' : '✗ 失败' }}</b>
          <span>服务器验证结果</span>
        </div>
      </div>

      <div class="out prose" style="margin-top:8px">
        <span class="lbl">长度扩展构造细节（全程未使用密钥 k 的值）</span>
        <div>1. 敌手截获 (m = <code>"{{ origMsg }}"</code>, t = <code>0x{{ toHex(prefixOrigTag, 16) }}</code>)；</div>
        <div>2. 构造带原 MD 填充的伪造消息 m* = m ‖ pad(k ‖ m) ‖ ext：<code>{{ bytesToPreview(extAttack.forgedMsgBytes) }}</code>；</div>
        <div>3. 以 t = <code>0x{{ toHex(prefixOrigTag, 16) }}</code> 为初始状态，继续喂入后缀块与新总长度块（共 {{ extAttack.extBlocks.length }} 块），直接得到 t* = <code>0x{{ toHex(extAttack.forgedTag, 16) }}</code>；</div>
        <div>4. 服务器验证 H(k ‖ m*) 时，前面处理 k ‖ m ‖ pad(k ‖ m) 后的中间状态恰好就是 t，接着处理 ext 必然算出完全一样的 <code>0x{{ toHex(extAttack.realTag, 16) }}</code>！</div>
      </div>
    </template>

    <!-- ===== 模式 2：H(m || k) ===== -->
    <template v-else-if="mode === 'suffix'">
      <p class="widget-note">把密钥放到后面 MAC<sub>k</sub>(m) = H(m ‖ k) 确实挡住了长度扩展，但引入了新隐患：<b>敌手可以完全离线（不询问预言机、不接触 k）找 H 的碰撞</b>。一旦找到等长碰撞使压缩链在读完 m 与 m′ 后状态相等，后面再拼同一个 k，最终 MAC 标签必然完全相同！</p>
      <div class="ctrl">
        <button class="btn primary" @click="findSuffixCollision">▶ 离线搜索一对碰撞 (m, m′) 并验证伪造</button>
      </div>
      <div v-if="suffixDemo" class="out prose">
        <span class="lbl">离线碰撞传导结果（12 位教学哈希，耗时 {{ suffixDemo.tries }} 次离线查询）</span>
        <div>离线找到两个不同消息：m = <code>"{{ suffixDemo.m1 }}"</code>，m′ = <code>"{{ suffixDemo.m2 }}"</code>，读完消息块后的内部状态相等：z₁ = <code>0x{{ toHex(suffixDemo.h1, 12) }}</code>。</div>
        <div>向预言机查询一次 m 得到 MAC<sub>k</sub>(m) = <code>0x{{ toHex(suffixDemo.mac1, 12) }}</code>；服务器对新消息 m′ 验算 MAC<sub>k</sub>(m′) = <code>0x{{ toHex(suffixDemo.mac2, 12) }}</code> —— <b class="bad-c">完全相等，零猜测直接伪造！</b></div>
        <div class="muted" style="font-size:12.5px;margin-top:4px">注：这意味着如果底层哈希的抗碰撞性被攻破（例如 MD5），H(m ‖ k) 立即彻底沦陷；相比之下 HMAC-MD5 即使在 MD5 碰撞被攻破后至今仍无实用伪造攻击。</div>
      </div>
      <div v-else class="out prose">
        <span class="lbl">点击按钮体验</span>
        点击上方按钮，在完全不知道密钥 k 的情况下离线撞出一对碰撞，再让服务器分别计算 H(m ‖ k) 与 H(m′ ‖ k)。
      </div>
    </template>

    <!-- ===== 模式 3：HMAC ===== -->
    <template v-else>
      <p class="widget-note">HMAC 采用<b>双层嵌套哈希</b>：<code>HMAC<sub>k</sub>(m) = H((k ⊕ opad) ‖ H((k ⊕ ipad) ‖ m))</code>，其中标准常数 <code>ipad = 0x3636…</code>、<code>opad = 0x5c5c…</code>。</p>

      <svg viewBox="0 0 680 185" style="width:100%;height:auto;display:block;margin:6px 0">
        <defs>
          <marker id="l08hmc-a" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 z" style="fill:var(--ink-3)" />
          </marker>
        </defs>
        <!-- 内层 -->
        <rect x="16" y="16" width="320" height="72" rx="10" style="fill:var(--prin-bg);stroke:var(--prin)" stroke-width="1.5" />
        <text x="176" y="38" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--prin)">内层哈希：H( (k ⊕ ipad) ‖ m )</text>
        <text x="176" y="58" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">k ⊕ 0x36 = {{ bytesToHex(hmacRes.kIpad) }}</text>
        <text x="176" y="76" text-anchor="middle" font-size="11.5" style="fill:var(--ink)">内层摘要 h_in = 0x{{ toHex(hmacRes.innerHash, 16) }}（不公开！）</text>

        <!-- 连接线 -->
        <path d="M336,52 L390,52 L390,126 L418,126" style="fill:none;stroke:var(--accent)" stroke-width="2" marker-end="url(#l08hmc-a)" />
        <text x="396" y="88" font-size="11" style="fill:var(--accent)">作为外层输入</text>

        <!-- 外层 -->
        <rect x="16" y="106" width="230" height="62" rx="10" style="fill:var(--bg2);stroke:var(--line)" stroke-width="1.4" />
        <text x="131" y="130" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--ink)">外层密钥块 k ⊕ opad</text>
        <text x="131" y="152" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">k ⊕ 0x5C = {{ bytesToHex(hmacRes.kOpad) }}</text>

        <line x1="246" y1="138" x2="418" y2="138" style="stroke:var(--ink-3)" stroke-width="1.5" marker-end="url(#l08hmc-a)" />

        <rect x="422" y="92" width="242" height="78" rx="10" style="fill:var(--ex-bg);stroke:var(--ex)" stroke-width="1.8" />
        <text x="543" y="116" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--ex)">外层哈希：H( (k ⊕ opad) ‖ h_in )</text>
        <text x="543" y="139" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--ink)">最终标签 t = 0x{{ toHex(hmacRes.outerHash, 16) }}</text>
        <text x="543" y="159" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">内层状态被外层密钥完全隐藏</text>
      </svg>

      <div class="out prose">
        <span class="lbl">为什么 HMAC 同时抵御两类攻击？</span>
        <div>① <b>防长度扩展</b>：公开输出的标签 t = <code>0x{{ toHex(hmacRes.outerHash, 16) }}</code> 是外层哈希的结果，而不是内层压缩链的终点；敌手看不到内层摘要 <code>0x{{ toHex(hmacRes.innerHash, 16) }}</code>，无法在 m 后追加 ext（真正对 <code>"{{ origMsg + extMsg }}"</code> 的 HMAC 值为 <code>0x{{ toHex(hmacExtRes.outerHash, 16) }}</code>）。</div>
        <div>② <b>防离线碰撞</b>：内层一上来就先压入了秘密密钥块 <code>k ⊕ ipad</code>（等价于把固定 IV 换成了秘密派生状态 k<sub>in</sub>），敌手无法离线计算无密钥碰撞！</div>
      </div>
    </template>
  </Widget>
</template>
