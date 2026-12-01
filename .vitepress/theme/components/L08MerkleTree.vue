<script setup lang="ts">
import { ref, computed } from 'vue'
import { buildMerkleTree, toyHashStr, toHex } from '../lib/l08'

const INIT_BLOCKS = ['File-1', 'File-2', 'File-3', 'File-4', 'File-5', 'File-6', 'File-7', 'File-8']
const cloudBlocks = ref<string[]>([...INIT_BLOCKS])
const selected = ref(2) // 默认验证第 3 块 x_3（0-based 下标 2）

// 本地保存的可信根哈希（基于初始正确数据构建）
const trustedTree = buildMerkleTree(INIT_BLOCKS, 16, 0x51a7)
const trustedRoot = trustedTree.root

// 云端当前实际数据（可能已被篡改）
const cloudTree = computed(() => buildMerkleTree(cloudBlocks.value, 16, 0x51a7))

// 针对选中叶子 selected，从可信树中取出验证路径上的 3 个兄弟节点（模拟云服务器发来的 proof）
// 注：真实场景中，如果云端篡改了块 x_i 并试图提交旧兄弟节点，重算出的根必然不等于 trustedRoot；
// 如果云端连兄弟节点一起重算，也无法撞出与 trustedRoot 相同的根（抗碰撞性）！
const proofSteps = computed(() => {
  const i = selected.value
  const leafVal = cloudBlocks.value[i]
  const hLeaf = toyHashStr(leafVal, 16, 0x51a7)

  // 层 3 兄弟（叶子）
  const sib3Idx = i ^ 1
  const sib3Hash = cloudTree.value.leaves[sib3Idx]
  const pair2Left = i % 2 === 0 ? hLeaf : sib3Hash
  const pair2Right = i % 2 === 0 ? sib3Hash : hLeaf
  const hLvl2 = toyHashStr(`${toHex(pair2Left, 16)}|${toHex(pair2Right, 16)}`, 16, 0x51a7)

  // 层 2 兄弟
  const idx2 = i >> 1
  const sib2Idx = idx2 ^ 1
  const sib2Hash = cloudTree.value.lvl2[sib2Idx]
  const pair1Left = idx2 % 2 === 0 ? hLvl2 : sib2Hash
  const pair1Right = idx2 % 2 === 0 ? sib2Hash : hLvl2
  const hLvl1 = toyHashStr(`${toHex(pair1Left, 16)}|${toHex(pair1Right, 16)}`, 16, 0x51a7)

  // 层 1 兄弟
  const idx1 = i >> 2
  const sib1Idx = idx1 ^ 1
  const sib1Hash = cloudTree.value.lvl1[sib1Idx]
  const pair0Left = idx1 % 2 === 0 ? hLvl1 : sib1Hash
  const pair0Right = idx1 % 2 === 0 ? sib1Hash : hLvl1
  const calcRoot = toyHashStr(`${toHex(pair0Left, 16)}|${toHex(pair0Right, 16)}`, 16, 0x51a7)

  return {
    i,
    sib3Idx, sib3Hash,
    idx2, sib2Idx, sib2Hash,
    idx1, sib1Idx, sib1Hash,
    hLeaf, hLvl2, hLvl1, calcRoot,
    ok: calcRoot === trustedRoot
  }
})

const isTampered = computed(() => cloudBlocks.value[selected.value] !== INIT_BLOCKS[selected.value])
const anyTampered = computed(() => cloudBlocks.value.some((v, idx) => v !== INIT_BLOCKS[idx]))

function tamperSelected() {
  const i = selected.value
  cloudBlocks.value[i] = cloudBlocks.value[i] === INIT_BLOCKS[i]
    ? `${INIT_BLOCKS[i]}*HACK`
    : INIT_BLOCKS[i]
}

function resetAll() {
  cloudBlocks.value = [...INIT_BLOCKS]
}

// SVG 坐标布局（8 叶子，宽 680，高 255）
const leafX = (i: number) => 45 + i * 84
const lvl2X = (i: number) => (leafX(2 * i) + leafX(2 * i + 1)) / 2
const lvl1X = (i: number) => (lvl2X(2 * i) + lvl2X(2 * i + 1)) / 2
const rootX = 340

function nodeFill(role: 'path' | 'sib' | 'bad' | 'normal') {
  if (role === 'bad') return 'var(--warn-bg)'
  if (role === 'path') return 'var(--ex-bg)'
  if (role === 'sib') return 'var(--prin-bg)'
  return 'var(--vp-c-bg)'
}
function nodeStroke(role: 'path' | 'sib' | 'bad' | 'normal') {
  if (role === 'bad') return 'var(--warn)'
  if (role === 'path') return 'var(--ex)'
  if (role === 'sib') return 'var(--prin)'
  return 'var(--line)'
}

function leafRole(i: number) {
  if (i === selected.value) return isTampered.value ? 'bad' : 'path'
  if (i === proofSteps.value.sib3Idx) return 'sib'
  return 'normal'
}
function lvl2Role(i: number) {
  if (i === proofSteps.value.idx2) return !proofSteps.value.ok ? 'bad' : 'path'
  if (i === proofSteps.value.sib2Idx) return 'sib'
  return 'normal'
}
function lvl1Role(i: number) {
  if (i === proofSteps.value.idx1) return !proofSteps.value.ok ? 'bad' : 'path'
  if (i === proofSteps.value.sib1Idx) return 'sib'
  return 'normal'
}
</script>

<template>
  <Widget title="Merkle Tree 远程存储一致性验证（8 块文件）">
    <p class="widget-note">客户端只在本地保存 1 个<b>可信根哈希 h<sub>1…8</sub> = 0x{{ toHex(trustedRoot, 16) }}</b>。点击任意叶子块 x<sub>i</sub>，观察云端只需回传 <b>log₂ 8 = 3 个兄弟节点（蓝色）</b> 就能完成本地验证；试试“篡改当前块”看根哈希如何立刻报警！</p>

    <div class="ctrl">
      <label>选择要验证的数据块：
        <select v-model.number="selected">
          <option v-for="(blk, i) in cloudBlocks" :key="i" :value="i">x_{{ i + 1 }}（当前内容："{{ blk }}"）</option>
        </select>
      </label>
      <button class="btn primary" @click="tamperSelected">
        {{ isTampered ? '↩ 恢复当前块原内容' : '⚡ 模拟云端篡改 x_' + (selected + 1) }}
      </button>
      <button v-if="anyTampered" class="btn" @click="resetAll">全部恢复</button>
    </div>

    <svg viewBox="0 0 680 250" style="width:100%;height:auto;display:block;margin:6px 0">
      <!-- 连线：根 ← 层 1 -->
      <line :x1="lvl1X(0)" y1="88" :x2="rootX" y2="48" style="stroke:var(--ink-3)" stroke-width="1.3" />
      <line :x1="lvl1X(1)" y1="88" :x2="rootX" y2="48" style="stroke:var(--ink-3)" stroke-width="1.3" />
      <!-- 连线：层 1 ← 层 2 -->
      <template v-for="i in 4" :key="'e2-' + i">
        <line :x1="lvl2X(i - 1)" y1="146" :x2="lvl1X((i - 1) >> 1)" y2="118" style="stroke:var(--ink-3)" stroke-width="1.2" />
      </template>
      <!-- 连线：层 2 ← 叶子 -->
      <template v-for="i in 8" :key="'e3-' + i">
        <line :x1="leafX(i - 1)" y1="204" :x2="lvl2X((i - 1) >> 1)" y2="176" style="stroke:var(--ink-3)" stroke-width="1.1" />
      </template>

      <!-- 根节点 h_{1..8} -->
      <g>
        <rect :x="rootX - 58" y="10" width="116" height="38" rx="8"
          :style="{ fill: proofSteps.ok ? 'var(--ex-bg)' : 'var(--warn-bg)', stroke: proofSteps.ok ? 'var(--ex)' : 'var(--warn)' }"
          stroke-width="2" />
        <text :x="rootX" y="26" text-anchor="middle" font-size="11.5" font-weight="700" style="fill:var(--ink)">h₁…₈（计算根）</text>
        <text :x="rootX" y="42" text-anchor="middle" font-size="11.5" :style="{ fill: proofSteps.ok ? 'var(--ex)' : 'var(--warn)', fontWeight: 700 }">
          0x{{ toHex(proofSteps.calcRoot, 16) }}
        </text>
      </g>

      <!-- 层 1 -->
      <g v-for="i in 2" :key="'l1-' + i">
        <rect :x="lvl1X(i - 1) - 48" y="84" width="96" height="34" rx="7"
          :style="{ fill: nodeFill(lvl1Role(i - 1)), stroke: nodeStroke(lvl1Role(i - 1)) }" stroke-width="1.6" />
        <text :x="lvl1X(i - 1)" y="99" text-anchor="middle" font-size="11" font-weight="600" style="fill:var(--ink)">
          {{ i === 1 ? 'h₁…₄' : 'h₅…₈' }}
        </text>
        <text :x="lvl1X(i - 1)" y="113" text-anchor="middle" font-size="10.5" style="fill:var(--ink-2)">
          0x{{ toHex(cloudTree.lvl1[i - 1], 16) }}
        </text>
      </g>

      <!-- 层 2 -->
      <g v-for="i in 4" :key="'l2-' + i">
        <rect :x="lvl2X(i - 1) - 38" y="142" width="76" height="34" rx="7"
          :style="{ fill: nodeFill(lvl2Role(i - 1)), stroke: nodeStroke(lvl2Role(i - 1)) }" stroke-width="1.5" />
        <text :x="lvl2X(i - 1)" y="157" text-anchor="middle" font-size="10.5" font-weight="600" style="fill:var(--ink)">
          h{{ 2 * i - 1 }}…{{ 2 * i }}
        </text>
        <text :x="lvl2X(i - 1)" y="171" text-anchor="middle" font-size="10" style="fill:var(--ink-2)">
          0x{{ toHex(cloudTree.lvl2[i - 1], 16) }}
        </text>
      </g>

      <!-- 叶子层 -->
      <g v-for="i in 8" :key="'lf-' + i" style="cursor:pointer" @click="selected = i - 1">
        <rect :x="leafX(i - 1) - 35" y="200" width="70" height="40" rx="6"
          :style="{ fill: nodeFill(leafRole(i - 1)), stroke: nodeStroke(leafRole(i - 1)) }"
          :stroke-width="selected === i - 1 ? 2.2 : 1.3" />
        <text :x="leafX(i - 1)" y="216" text-anchor="middle" font-size="10.5" font-weight="700" style="fill:var(--ink)">H(x{{ i }})</text>
        <text :x="leafX(i - 1)" y="232" text-anchor="middle" font-size="10" style="fill:var(--ink-2)">0x{{ toHex(cloudTree.leaves[i - 1], 16) }}</text>
      </g>
    </svg>

    <div class="stats">
      <div class="stat"><b>0x{{ toHex(trustedRoot, 16) }}</b><span>本地可信根 h₁…₈</span></div>
      <div class="stat"><b :class="proofSteps.ok ? 'ok-c' : 'bad-c'">0x{{ toHex(proofSteps.calcRoot, 16) }}</b><span>客户端沿认证路径重算根</span></div>
      <div class="stat"><b :class="proofSteps.ok ? 'ok-c' : 'bad-c'">{{ proofSteps.ok ? '✓ 一致性通过' : '✗ 检测到篡改!' }}</b><span>校验结果</span></div>
      <div class="stat"><b>3 个哈希</b><span>通信量 O(log₂ N)</span></div>
    </div>

    <div class="out prose">
      <span class="lbl">验证 x<sub>{{ selected + 1 }}</sub> 所需的认证路径（Proof）</span>
      云端发送数据块 <code>x_{{ selected + 1 }} = "{{ cloudBlocks[selected] }}"</code> 以及 3 个兄弟节点哈希：
      <code>H(x_{{ proofSteps.sib3Idx + 1 }}) = 0x{{ toHex(proofSteps.sib3Hash, 16) }}</code>、
      <code>0x{{ toHex(proofSteps.sib2Hash, 16) }}</code>、
      <code>0x{{ toHex(proofSteps.sib1Hash, 16) }}</code>。
      客户端依次向上做 3 次哈希计算即可对比本地根。若云端篡改数据却仍想通过验证，就必须为哈希函数 H 构造出一对碰撞！
    </div>
  </Widget>
</template>
