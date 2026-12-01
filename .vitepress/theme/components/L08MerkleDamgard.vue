<script setup lang="ts">
import { ref, computed } from 'vue'
import { mdHash, strToBytes, bytesToHex, toHex } from '../lib/l08'

const tab = ref<'exec' | 'proof'>('exec')

// ===== 标签 1：正向执行（分块填充 + 链式压缩） =====
const msg = ref('NJU-Crypto')
const msg2 = ref('NJU-Crypt0') // 仅差 1 位用于对比雪崩
const compareAvalanche = ref(false)
const blockBytes = 4 // 每块 32 位（4 字节），方便直观看块边界与长度块

const trace1 = computed(() => mdHash(strToBytes(msg.value), 16, 0x51a7, blockBytes, true, 0))
const trace2 = computed(() => mdHash(strToBytes(msg2.value), 16, 0x51a7, blockBytes, true, 0))

const diffBits = computed(() => {
  let x = trace1.value.digest ^ trace2.value.digest
  let c = 0
  while (x) { c += x & 1; x >>>= 1 }
  return c
})

function blockAscii(blk: number[]): string {
  return blk.map(b => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '·')).join('')
}

// ===== 标签 2：定理 5.4 碰撞回溯证明交互 =====
type ProofCase = 'diffLen' | 'sameLen' | 'noLenPad'
const pCase = ref<ProofCase>('diffLen')
const backStep = ref(0) // 回溯步数（从末尾向左检查）

// 构造清晰的演示链（展示状态与块，重点演示回溯逻辑）
interface ChainRow {
  idx: number
  label: string
  xA: string
  xB: string
  zInA: string
  zInB: string
  zOutA: string
  zOutB: string
  inDiff: boolean
  outEq: boolean
}

const proofData = computed(() => {
  if (pCase.value === 'diffLen') {
    const rows: ChainRow[] = [
      { idx: 1, label: 'x₁', xA: '41 42 43 44', xB: '41 42 43 44', zInA: '0000', zInB: '0000', zOutA: '7A1C', zOutB: '7A1C', inDiff: false, outEq: true },
      { idx: 2, label: 'x₂ / x′₂', xA: '45 00 00 00', xB: '45 46 47 00', zInA: '7A1C', zInB: '7A1C', zOutA: '9E04', zOutB: '3B88', inDiff: true, outEq: false },
      { idx: 3, label: '长度块 L', xA: 'L = 40 bit', xB: 'L′ = 56 bit', zInA: '9E04', zInB: '3B88', zOutA: 'F2D1', zOutB: 'F2D1', inDiff: true, outEq: true }
    ]
    return {
      maxSteps: 1,
      rows,
      collisionAt: 2,
      summary: '情形 1（|x| ≠ |x′|）：因为最后一块存的是原始长度 L 与 L′，必有 x_{B+1} ≠ x′_{B′+1}！但最终输出相等 z_{B+1} = z′_{B′+1} = F2D1，因此最后一次调用 hˢ 的两个输入 (z_B ‖ L) ≠ (z′_{B′} ‖ L′) 直接构成了压缩函数 hˢ 的碰撞，一步定位！'
    }
  }
  if (pCase.value === 'sameLen') {
    const rows: ChainRow[] = [
      { idx: 1, label: '第 1 块', xA: '68 65 6C 6C', xB: '68 65 6C 6C', zInA: '0000', zInB: '0000', zOutA: '4C91', zOutB: '4C91', inDiff: false, outEq: true },
      { idx: 2, label: '第 2 块', xA: '6F 21 00 00', xB: '6F 3F 00 00', zInA: '4C91', zInB: '4C91', zOutA: 'A83E', zOutB: 'A83E', inDiff: true, outEq: true },
      { idx: 3, label: '第 3 块', xA: '74 65 73 74', xB: '74 65 73 74', zInA: 'A83E', zInB: 'A83E', zOutA: '19B7', zOutB: '19B7', inDiff: false, outEq: true },
      { idx: 4, label: '长度块 L', xA: 'L = 96 bit', xB: 'L′ = 96 bit', zInA: '19B7', zInB: '19B7', zOutA: 'E502', zOutB: 'E502', inDiff: false, outEq: true }
    ]
    return {
      maxSteps: 3,
      rows,
      collisionAt: 1,
      summary: '情形 2（|x| = |x′| ⇒ B = B′ 且长度块相等）：从最后一块向左回溯。只要本块输出相等、输入也相等（z_{i-1}=z′_{i-1} 且 x_i=x′_i），就继续左移；因为 x ≠ x′，必有某一块 x_i ≠ x′_i，而最右侧第一个满足输入不同的块（此处为第 2 块）必然产生 hˢ 的碰撞！'
    }
  }
  // 反例：删掉长度块
  const rows: ChainRow[] = [
    { idx: 1, label: 'x′₁（前缀块）', xA: '（无）', xB: '任意块 x′₁', zInA: '—', zInB: 'IV', zOutA: '—', zOutB: 'z′₁ = IV?', inDiff: false, outEq: false },
    { idx: 2, label: '共同后缀块', xA: 'x₁ = M', xB: 'x′₂ = M', zInA: 'IV = z′₁', zInB: 'z′₁', zOutA: 'C044', zOutB: 'C044', inDiff: false, outEq: true }
  ]
  return {
    maxSteps: 1,
    rows,
    collisionAt: -1,
    summary: '为什么必须追加长度块 L？若没有长度块：只要给短消息 x = M 前面拼一块让 hˢ(IV ‖ x′₁) = IV 的块（或把 0 补齐的尾块去掉/添上 0 字节，如 "A" 与 "A\\0"），两者的分块或最终输出完全一致，却无法从最后一块回溯出 hˢ 的碰撞！追加长度块彻底封死了“不同长度补 0 后变成相同块序列”以及“前缀吸收”两类漏洞。'
  }
})

const inspectIdx = computed(() => {
  const n = proofData.value.rows.length
  return Math.max(0, n - 1 - backStep.value)
})

function setCase(c: ProofCase) {
  pCase.value = c
  backStep.value = 0
}
</script>

<template>
  <Widget title="Merkle–Damgård 变换与定理 5.4 碰撞回溯">
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: tab === 'exec' }" @click="tab = 'exec'">① 分块填充与链式压缩</button>
        <button :class="{ on: tab === 'proof' }" @click="tab = 'proof'">② 定理 5.4 碰撞回溯证明</button>
      </div>
    </div>

    <!-- ===== 标签 1 ===== -->
    <template v-if="tab === 'exec'">
      <p class="widget-note">演示用压缩函数 hˢ 把 (a+b) 位压成 a 位（此处 a = 16 位，块长 b = 32 位 = 4 字节，IV = 0x0000）。任意输入先补 0 到 4 字节倍数，再在末尾追加记录原始比特长度 L 的第 B+1 块。</p>
      <div class="ctrl">
        <label style="flex:1;min-width:200px">输入消息 x
          <input v-model="msg" type="text" maxlength="20" style="flex:1">
        </label>
        <label><input v-model="compareAvalanche" type="checkbox"> 对比雪崩效应</label>
      </div>
      <div v-if="compareAvalanche" class="ctrl">
        <label style="flex:1;min-width:200px">对比消息 x′
          <input v-model="msg2" type="text" maxlength="20" style="flex:1">
        </label>
      </div>

      <div class="stats">
        <div class="stat"><b>{{ trace1.pad.origBitLen }} bit</b><span>原始长度 L</span></div>
        <div class="stat"><b>{{ trace1.pad.padBytesCount }} 字节</b><span>末尾补 0</span></div>
        <div class="stat"><b>{{ trace1.pad.dataBlocks.length }} + 1 块</b><span>数据块 B + 长度块</span></div>
        <div class="stat"><b style="color:var(--accent)">0x{{ toHex(trace1.digest, 16) }}</b><span>最终摘要 Hˢ(x)</span></div>
      </div>

      <!-- 链式压缩可视化 -->
      <div class="chain-wrap">
        <div class="iv-pill">z₀ = IV<br><b>0x{{ toHex(trace1.iv, 16) }}</b></div>
        <template v-for="(blk, i) in trace1.pad.allBlocks" :key="i">
          <div class="arrow-col">→</div>
          <div class="md-step" :class="{ lenblk: i === trace1.pad.allBlocks.length - 1 }">
            <div class="blk-top">
              <span class="blk-tag">x<sub>{{ i + 1 }}</sub><template v-if="i === trace1.pad.allBlocks.length - 1"> = L</template></span>
              <code>{{ bytesToHex(blk) }}</code>
              <small>{{ i === trace1.pad.allBlocks.length - 1 ? `L = ${trace1.pad.origBitLen} bit` : `"${blockAscii(blk)}"` }}</small>
            </div>
            <div class="blk-fn">hˢ(z<sub>{{ i }}</sub> ‖ x<sub>{{ i + 1 }}</sub>)</div>
            <div class="blk-out">z<sub>{{ i + 1 }}</sub> = <b>0x{{ toHex(trace1.states[i + 1], 16) }}</b></div>
          </div>
        </template>
      </div>

      <div v-if="compareAvalanche" class="out prose" style="margin-top:10px">
        <span class="lbl">雪崩对比</span>
        Hˢ("{{ msg }}") = <b>0x{{ toHex(trace1.digest, 16) }}</b>，
        Hˢ("{{ msg2 }}") = <b>0x{{ toHex(trace2.digest, 16) }}</b> ——
        16 位输出中有 <b style="color:var(--accent)">{{ diffBits }} 位</b>发生翻转（理想雪崩期望约 8 位）。
      </div>
    </template>

    <!-- ===== 标签 2：定理 5.4 回溯 ===== -->
    <template v-else>
      <p class="widget-note">反证法核心：只要敌手交出任意一对大哈希碰撞 Hˢ(x) = Hˢ(x′)（x ≠ x′），我们就能在多项式时间内沿着链条<b>从右向左回溯</b>，必然定位到某一步调用了压缩函数 hˢ 的碰撞！</p>
      <div class="ctrl">
        <div class="seg">
          <button :class="{ on: pCase === 'diffLen' }" @click="setCase('diffLen')">情形 1：|x| ≠ |x′|</button>
          <button :class="{ on: pCase === 'sameLen' }" @click="setCase('sameLen')">情形 2：|x| = |x′|</button>
          <button :class="{ on: pCase === 'noLenPad' }" @click="setCase('noLenPad')">若删掉长度块会怎样？</button>
        </div>
        <button v-if="pCase === 'sameLen'" class="btn primary"
          :disabled="backStep >= proofData.maxSteps - 1"
          @click="backStep = Math.min(proofData.maxSteps - 1, backStep + 1)">
          ← 向左回溯一步（当前检查第 {{ inspectIdx + 1 }} 块）
        </button>
        <button v-if="pCase === 'sameLen' && backStep > 0" class="btn" @click="backStep = 0">重置</button>
      </div>

      <table class="mini-table" style="margin-top:8px">
        <thead>
          <tr>
            <th>块位置</th>
            <th>消息 x 的输入 (z<sub>i−1</sub>, x<sub>i</sub>)</th>
            <th>消息 x′ 的输入 (z′<sub>i−1</sub>, x′<sub>i</sub>)</th>
            <th>输出 z<sub>i</sub> vs z′<sub>i</sub></th>
            <th>回溯判定</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(r, idx) in proofData.rows" :key="r.idx"
            :class="{
              hit: idx === proofData.collisionAt && (pCase !== 'sameLen' || idx >= inspectIdx),
              cur: pCase === 'sameLen' && idx === inspectIdx && idx !== proofData.collisionAt
            }">
            <td><b>{{ r.label }}</b></td>
            <td><code>({{ r.zInA }}, {{ r.xA }})</code></td>
            <td><code>({{ r.zInB }}, {{ r.xB }})</code></td>
            <td><code>{{ r.zOutA }}</code> {{ r.outEq ? '=' : '≠' }} <code>{{ r.zOutB }}</code></td>
            <td>
              <span v-if="pCase === 'noLenPad' && idx === 1" class="bad-c">输出相等，但输入也相等——找不到 hˢ 碰撞！</span>
              <span v-else-if="idx === proofData.collisionAt && (pCase !== 'sameLen' || idx >= inspectIdx)" class="ok-c">
                <b>★ 找到 hˢ 碰撞！</b>（输入不同，输出相同）
              </span>
              <span v-else-if="pCase === 'sameLen' && idx >= inspectIdx" class="muted">输入输出皆相同 → 继续向左查 z<sub>{{ idx }}</sub>=z′<sub>{{ idx }}</sub></span>
              <span v-else class="muted">—</span>
            </td>
          </tr>
        </tbody>
      </table>

      <div class="out prose" style="margin-top:10px">
        <span class="lbl">回溯结论</span>
        {{ proofData.summary }}
      </div>
    </template>
  </Widget>
</template>

<style scoped>
.chain-wrap { display: flex; align-items: stretch; gap: 6px; overflow-x: auto; padding: 8px 2px; }
.iv-pill {
  flex: none; display: flex; flex-direction: column; justify-content: center; align-items: center;
  padding: 8px 10px; border-radius: 8px; border: 1.5px dashed var(--prin); background: var(--prin-bg);
  font-size: 12px; color: var(--prin); text-align: center; font-family: var(--vp-font-family-mono);
}
.arrow-col { flex: none; display: flex; align-items: center; color: var(--ink-3); font-weight: 700; }
.md-step {
  flex: none; min-width: 128px; border: 1.5px solid var(--line); border-radius: 9px;
  background: var(--vp-c-bg); overflow: hidden; display: flex; flex-direction: column;
}
.md-step.lenblk { border-color: var(--accent); }
.blk-top { padding: 6px 8px; background: var(--bg2); border-bottom: 1px solid var(--line); display: flex; flex-direction: column; gap: 2px; font-size: 11.5px; }
.blk-top code { font-family: var(--vp-font-family-mono); font-size: 11px; color: var(--ink); }
.blk-top small { color: var(--ink-3); font-size: 10.5px; }
.blk-tag { font-weight: 700; color: var(--accent); }
.blk-fn { padding: 7px 8px; text-align: center; font-size: 12px; font-weight: 600; color: var(--ink-2); }
.blk-out { padding: 5px 8px; border-top: 1px dashed var(--line); text-align: center; font-size: 12px; font-family: var(--vp-font-family-mono); color: var(--ink); }
.md-step.lenblk .blk-out { background: var(--accent-soft); color: var(--accent); }
tr.hit td { background: var(--ex-bg); }
tr.cur td { background: var(--accent-soft); }
.btn:disabled { opacity: .45; cursor: not-allowed; }
</style>
