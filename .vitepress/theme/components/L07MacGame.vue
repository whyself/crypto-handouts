<script setup lang="ts">
import { ref, computed } from 'vue'
import { toyPrfStr, hex, parseHex, randInt } from '../lib/l07'

// MAC 安全实验：Mac-forge（普通安全）vs Mac-sforge（强安全）
type GameMode = 'forge' | 'sforge'
type SchemeId = 'weak-strong' | 'linear' | 'canonical'

interface QueryEntry {
  m: string
  t: string
}

const game = ref<GameMode>('sforge')
const scheme = ref<SchemeId>('weak-strong')
const key = ref(0x52a71d3c)
const qMsg = ref('PAY $10')
const forgeMsg = ref('PAY $10')
const forgeTag = ref('')
const log = ref<QueryEntry[]>([])
const verdict = ref<{ ok: boolean; vrfy: boolean; fresh: boolean; text: string } | null>(null)
const guessStats = ref<{ tries: number; hits: number } | null>(null)

function computeCanonicalTag(k: number, m: string): number {
  return toyPrfStr(k, m, 12) // 12 位教学标签（3 个十六进制字符）
}

function macOracle(m: string): string {
  if (scheme.value === 'linear') {
    // 玩具线性不安全 MAC：t = (k & 0xfff) ^ hash(m)，可反推密钥
    const h = m.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) & 0xfff, 0)
    return hex((key.value & 0xfff) ^ h, 12)
  }
  const base = computeCanonicalTag(key.value, m)
  if (scheme.value === 'weak-strong') {
    // 普通安全但不强安全：末尾拼 1 个冗余位（验证时忽略该位）
    const rBit = log.value.length % 2
    return `${hex(base, 12)}-${rBit}`
  }
  return hex(base, 12)
}

function verifyTag(m: string, tRaw: string): boolean {
  const t = tRaw.trim().toUpperCase()
  if (scheme.value === 'linear') {
    const h = m.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) & 0xfff, 0)
    return t === hex((key.value & 0xfff) ^ h, 12)
  }
  const expected = hex(computeCanonicalTag(key.value, m), 12)
  if (scheme.value === 'weak-strong') {
    const parts = t.split('-')
    if (parts.length !== 2) return false
    return parts[0] === expected && (parts[1] === '0' || parts[1] === '1')
  }
  return t === expected
}

function doQuery() {
  const m = qMsg.value.trim()
  if (!m) return
  const t = macOracle(m)
  log.value.push({ m, t })
  // 方便体验：自动填入参考值
  if (!forgeTag.value) {
    forgeMsg.value = m
    forgeTag.value = t
  }
}

function submitForge() {
  const m = forgeMsg.value.trim()
  const t = forgeTag.value.trim().toUpperCase()
  if (!m || !t) return
  const vrfy = verifyTag(m, t)
  const fresh = game.value === 'forge'
    ? !log.value.some(q => q.m === m)
    : !log.value.some(q => q.m === m && q.t === t)
  const ok = vrfy && fresh
  let text = ''
  if (ok) {
    text = game.value === 'forge'
      ? `伪造成功！Vrfy(m*, t*) = 1 且 m* ∉ Q，实验 Mac-forge 输出 1。`
      : `强安全被攻破！Vrfy(m*, t*) = 1 且 (m*, t*) ∉ Q，实验 Mac-sforge 输出 1。`
  } else if (!vrfy) {
    text = `验证失败：Vrfy(m*, t*) = 0，实验输出 0。`
  } else {
    text = game.value === 'forge'
      ? `虽然 Vrfy = 1，但消息 m* 已在查询集 Q 中（m* ∈ Q），不符合 Mac-forge 要求，实验输出 0。`
      : `虽然 Vrfy = 1，但消息-标签对 (m*, t*) 已在 Q 中，不符合 Mac-sforge 要求，实验输出 0。`
  }
  verdict.value = { ok, vrfy, fresh, text }
}

function quickExploit() {
  if (scheme.value === 'weak-strong') {
    if (!log.value.length) {
      qMsg.value = 'PAY $10'
      doQuery()
    }
    const last = log.value[log.value.length - 1]
    const [core, bit] = last.t.split('-')
    forgeMsg.value = last.m
    forgeTag.value = `${core}-${bit === '0' ? '1' : '0'}`
    submitForge()
  } else if (scheme.value === 'linear') {
    qMsg.value = 'A'
    doQuery()
    const known = log.value[log.value.length - 1]
    const hKnown = known.m.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) & 0xfff, 0)
    const recoveredK = (parseHex(known.t, 12) ?? 0) ^ hKnown
    const target = 'PAY $9999'
    const hTarget = target.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) & 0xfff, 0)
    forgeMsg.value = target
    forgeTag.value = hex(recoveredK ^ hTarget, 12)
    submitForge()
  } else {
    // 对规范验证强安全 MAC，做 200 次盲猜统计
    const target = 'NEW MSG'
    let hits = 0
    for (let i = 0; i < 200; i++) {
      const g = hex(randInt(12), 12)
      if (verifyTag(target, g)) hits++
    }
    guessStats.value = { tries: 200, hits }
    forgeMsg.value = target
    forgeTag.value = hex(randInt(12), 12)
    submitForge()
  }
}

function reset(newKey = false) {
  if (newKey) key.value = randInt(30) ^ 0x2468ace1
  log.value = []
  verdict.value = null
  guessStats.value = null
  forgeTag.value = ''
}

function pickScheme(s: SchemeId) {
  scheme.value = s
  reset(false)
}

const schemeDesc = computed(() => {
  if (scheme.value === 'weak-strong') {
    return '方案 A（普通安全 ≠ 强安全）：Mac_k(m) 输出 ⟨F_k(m), r⟩，其中 r ∈ {0,1} 是冗余比特；Vrfy 只核对 F_k(m) 而忽略 r。无法为新消息伪造标签，但可以轻松把同一消息的标签末尾 0↔1 翻出新标签！'
  }
  if (scheme.value === 'linear') {
    return '方案 B（线性不安全 MAC）：Mac_k(m) = k ⊕ h(m)。查询 1 条消息即可算回 k = t ⊕ h(m)，进而伪造任意新消息的有效标签，两种安全实验都会直接失守。'
  }
  return '方案 C（构造 4.5，确定性 + 规范验证）：Mac_k(m) = F_k(m)，Vrfy 重新计算并判等。由命题 4.4，它既是普通安全 MAC 也是强安全 MAC——新消息盲猜命中率仅 2⁻¹² ≈ 0.024%（实际 128 位时为 2⁻¹²⁸）。'
})
</script>

<template>
  <Widget title="MAC 安全实验：Mac-forge 与 Mac-sforge 对比">
    <p class="widget-note">
      对比两种实验的“新鲜度条件”：<b>Mac-forge</b> 要求新消息 <code>m* ∉ Q</code>；<b>Mac-sforge</b> 只需新对 <code>(m*, t*) ∉ Q</code>（允许重用已查询过的消息，只要标签不同）。
    </p>
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: game === 'forge' }" @click="game = 'forge'; verdict = null">普通安全：Mac-forge (m* ∉ Q)</button>
        <button :class="{ on: game === 'sforge' }" @click="game = 'sforge'; verdict = null">强安全：Mac-sforge ((m*,t*) ∉ Q)</button>
      </div>
    </div>
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: scheme === 'weak-strong' }" @click="pickScheme('weak-strong')">方案 A：带冗余位（普通✓ 强✗）</button>
        <button :class="{ on: scheme === 'linear' }" @click="pickScheme('linear')">方案 B：线性 MAC（全✗）</button>
        <button :class="{ on: scheme === 'canonical' }" @click="pickScheme('canonical')">方案 C：构造 4.5（全✓）</button>
      </div>
      <button class="btn" @click="reset(true)">↺ 换密钥重来</button>
    </div>

    <div class="out prose" style="margin-bottom:10px">{{ schemeDesc }}</div>

    <div class="grid2">
      <div>
        <div class="sub">① 查询标签预言机 Mac<sub>k</sub>(·)</div>
        <div class="ctrl" style="margin:6px 0">
          <input v-model="qMsg" type="text" placeholder="输入消息 m" style="flex:1" @keyup.enter="doQuery" />
          <button class="btn" @click="doQuery">查询标签</button>
        </div>
        <div class="logbox">
          <table class="mini-table">
            <thead>
              <tr><th>#</th><th>已查消息 m</th><th>返回标签 t</th></tr>
            </thead>
            <tbody>
              <tr v-for="(q, i) in log" :key="i">
                <td>{{ i + 1 }}</td>
                <td><code>{{ q.m }}</code></td>
                <td><code>{{ q.t }}</code></td>
              </tr>
              <tr v-if="!log.length"><td colspan="3" class="muted">尚未查询（查询集 Q 为空）</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <div class="sub">② 提交伪造 (m*, t*)</div>
        <div class="form-col">
          <label>伪造消息 m* <input v-model="forgeMsg" type="text" placeholder="如 PAY $10 或 PAY $9999" /></label>
          <label>伪造标签 t* <input v-model="forgeTag" type="text" placeholder="如 3A9-1 或 7C4" /></label>
        </div>
        <div class="ctrl">
          <button class="btn primary" @click="submitForge">提交验证</button>
          <button class="btn" @click="quickExploit">
            {{ scheme === 'canonical' ? '盲猜 200 次试试' : '⚡ 一键演示攻击' }}
          </button>
        </div>
        <div v-if="verdict" class="out prose">
          <div class="checks">
            <span :class="verdict.vrfy ? 'ok-c' : 'bad-c'">条件 (1) Vrfy<sub>k</sub>(m*, t*) = {{ verdict.vrfy ? '1 ✓' : '0 ✗' }}</span>
            <span :class="verdict.fresh ? 'ok-c' : 'bad-c'">条件 (2) {{ game === 'forge' ? 'm* ∉ Q' : '(m*, t*) ∉ Q' }}：{{ verdict.fresh ? '满足 ✓' : '不满足 ✗' }}</span>
          </div>
          <div style="margin-top:4px"><b :class="verdict.ok ? 'bad-c' : 'ok-c'">{{ verdict.text }}</b></div>
        </div>
        <p v-if="guessStats && scheme === 'canonical'" class="widget-note" style="margin:6px 0 0">
          对新消息盲猜 {{ guessStats.tries }} 次命中 <b>{{ guessStats.hits }}</b> 次（理论期望 {{ (guessStats.tries / 4096).toFixed(3) }} 次）。
        </p>
      </div>
    </div>
  </Widget>
</template>

<style scoped>
.grid2 { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px; }
.sub { font-size: 13px; font-weight: 700; color: var(--ink-2); }
.logbox { max-height: 190px; overflow: auto; border: 1px solid var(--line); border-radius: 8px; }
.form-col { display: flex; flex-direction: column; gap: 6px; margin: 6px 0; }
.form-col label { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--ink-2); }
.form-col input {
  flex: 1; font: 13.5px var(--vp-font-family-mono); color: var(--ink);
  background: var(--vp-c-bg); border: 1px solid var(--line); border-radius: 7px; padding: 5px 8px;
}
.checks { display: flex; flex-wrap: wrap; gap: 12px; font-size: 13px; font-weight: 600; }
@media (max-width: 640px) { .grid2 { grid-template-columns: 1fr; } }
</style>
