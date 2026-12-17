<script setup lang="ts">
import { ref, computed } from 'vue'
import { analyzeAdditiveGroup, analyzeMultiplicativeGroup } from '../lib/l10b'

interface GroupPreset {
  id: string
  label: string
  kind: 'add' | 'mul'
  n: number
  note: string
}

const GROUPS: GroupPreset[] = [
  { id: 'z5_add', label: 'Z₅ (加法, P27例1)', kind: 'add', n: 5, note: '加法群 (Z₅, +)，阶 m = 5（素数），单位元为 0。' },
  { id: 'z5_mul', label: 'Z₅* (乘法, P27例2)', kind: 'mul', n: 5, note: '乘法群 (Z₅*, ×)，阶 m = φ(5) = 4，单位元为 1。' },
  { id: 'z6_add', label: 'Z₆ (加法)', kind: 'add', n: 6, note: '加法群 (Z₆, +)，阶 m = 6，只有与 6 互素的 1 和 5 是生成元。' },
  { id: 'z7_mul', label: 'Z₇* (p=7, q=6)', kind: 'mul', n: 7, note: '乘法群 (Z₇*, ×)：模数 p = 7，但群阶 q = φ(7) = 6！生成元为 3 和 5（指数按 mod 6，群乘按 mod 7）。' },
  { id: 'z11_mul', label: 'Z₁₁* (乘法)', kind: 'mul', n: 11, note: '乘法群 (Z₁₁*, ×)，阶 m = 10，内含阶为 5 的素数阶子群 ⟨4⟩ = {1,4,5,9,3}。' },
  { id: 'z8_mul', label: 'Z₈* (非循环反例)', kind: 'mul', n: 8, note: '乘法群 (Z₈*, ×) = {1,3,5,7}，阶 m = 4，但所有非单位元阶均为 2，无生成元！' },
  { id: 'z15_mul', label: 'Z₁₅* (非循环反例)', kind: 'mul', n: 15, note: '由 CRT 知 Z₁₅* ≃ Z₅* × Z₃*，阶 m = 8，最大元素阶仅 lcm(4,2)=4 < 8，故非循环群！' }
]

const gIdx = ref(1)
const preset = computed(() => GROUPS[gIdx.value])
const analysis = computed(() =>
  preset.value.kind === 'add'
    ? analyzeAdditiveGroup(preset.value.n)
    : analyzeMultiplicativeGroup(preset.value.n)
)

const selectedEl = ref<number>(2)

function selectGroup(i: number) {
  gIdx.value = i
  const els = GROUPS[i].kind === 'add'
    ? analyzeAdditiveGroup(GROUPS[i].n).elements
    : analyzeMultiplicativeGroup(GROUPS[i].n).elements
  selectedEl.value = els[1] ?? els[0]
}

const activeRow = computed(() =>
  analysis.value.rows.find((r) => r.el === selectedEl.value) ?? analysis.value.rows[0]
)

// 环形节点坐标（圆心 160, 120，半径 92）
const nodes = computed(() => {
  const els = analysis.value.elements
  const total = els.length
  return els.map((el, idx) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * idx) / total
    const x = 160 + 92 * Math.cos(angle)
    const y = 120 + 92 * Math.sin(angle)
    return { el, x, y }
  })
})

const nodeMap = computed(() => {
  const map = new Map<number, { x: number; y: number }>()
  for (const nd of nodes.value) map.set(nd.el, { x: nd.x, y: nd.y })
  return map
})

const orbitEdges = computed(() => {
  const seq = activeRow.value.subgroup
  if (seq.length <= 1) return []
  const edges: { x1: number; y1: number; x2: number; y2: number; step: number }[] = []
  for (let i = 0; i < seq.length; i++) {
    const a = nodeMap.value.get(seq[i])
    const b = nodeMap.value.get(seq[(i + 1) % seq.length])
    if (!a || !b) continue
    // 稍微缩短端点，避免盖住圆心文字
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len = Math.hypot(dx, dy) || 1
    const pad = 18
    edges.push({
      x1: a.x + (dx / len) * pad,
      y1: a.y + (dy / len) * pad,
      x2: b.x - (dx / len) * pad,
      y2: b.y - (dy / len) * pad,
      step: i + 1
    })
  }
  return edges
})

function formatPower(g: number, k: number): string {
  return preset.value.kind === 'add' ? `${k}·${g}` : `${g}^${k}`
}
</script>

<template>
  <Widget title="群元素的阶、生成子群与有限循环群探索器">
    <p class="widget-note">
      切换不同的有限群，点击任意元素 g 查看其生成的子群 ⟨g⟩ 与阶 ord(g)。观察何时 ⟨g⟩ 能铺满整个圆环（即 g 为生成元、G 为循环群），以及为什么 Z₈*、Z₁₅* 不是循环群。
    </p>

    <div class="ctrl">
      <div class="seg">
        <button
          v-for="(gr, i) in GROUPS" :key="gr.id"
          :class="{ on: gIdx === i }"
          @click="selectGroup(i)"
        >{{ gr.label }}</button>
      </div>
    </div>

    <div class="stats">
      <div class="stat"><b>m = {{ analysis.order }}</b><span>群的阶 |G|</span></div>
      <div class="stat">
        <b :class="analysis.isCyclic ? 'ok-c' : 'bad-c'">{{ analysis.isCyclic ? '是循环群 ✓' : '非循环群 ✗' }}</b>
        <span>{{ analysis.isCyclic ? '生成元：{' + analysis.generators.join(', ') + '}' : '不存在阶等于 |G| 的元素' }}</span>
      </div>
      <div class="stat">
        <b>ord({{ activeRow.el }}) = {{ activeRow.order }}</b>
        <span>{{ activeRow.isGenerator ? '当前元素是生成元！' : `真子群（${activeRow.order} | ${analysis.order}）` }}</span>
      </div>
    </div>

    <p class="widget-note" style="margin-bottom:6px">{{ preset.note }}</p>

    <div class="two-col" style="display:grid;grid-template-columns:320px 1fr;gap:14px;align-items:start">
      <!-- 左侧 SVG 环形轨道 -->
      <div style="border:1px solid var(--line);border-radius:10px;background:var(--vp-c-bg);padding:6px">
        <svg viewBox="0 0 320 245" style="width:100%;height:auto;display:block">
          <defs>
            <marker id="l10b-cyc-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" style="fill:var(--accent)" />
            </marker>
          </defs>
          <circle cx="160" cy="120" r="92" style="fill:none;stroke:var(--line);stroke-dasharray:4 4" />
          <line
            v-for="edge in orbitEdges" :key="edge.step"
            :x1="edge.x1" :y1="edge.y1" :x2="edge.x2" :y2="edge.y2"
            style="stroke:var(--accent);stroke-width:1.8;opacity:0.8"
            marker-end="url(#l10b-cyc-arrow)"
          />
          <g
            v-for="nd in nodes" :key="nd.el"
            style="cursor:pointer"
            @click="selectedEl = nd.el"
          >
            <circle
              :cx="nd.x" :cy="nd.y" r="15"
              :style="{
                fill: nd.el === activeRow.el
                  ? 'var(--accent)'
                  : activeRow.subgroup.includes(nd.el)
                    ? 'var(--ex-bg)'
                    : 'var(--paper)',
                stroke: nd.el === activeRow.el
                  ? 'var(--accent)'
                  : activeRow.subgroup.includes(nd.el)
                    ? 'var(--ex)'
                    : 'var(--line)',
                strokeWidth: nd.el === activeRow.el ? '2.5' : '1.5'
              }"
            />
            <text
              :x="nd.x" :y="nd.y + 4" text-anchor="middle" font-size="12.5" font-weight="700"
              :style="{ fill: nd.el === activeRow.el ? 'var(--vp-c-bg)' : 'var(--ink)' }"
            >{{ nd.el }}</text>
          </g>
          <text x="160" y="236" text-anchor="middle" font-size="11.5" style="fill:var(--ink-3)">
            点击节点切换 g · 绿底节点 ∈ ⟨{{ activeRow.el }}⟩
          </text>
        </svg>
      </div>

      <!-- 右侧元素阶总表 -->
      <div style="overflow-x:auto">
        <table class="mini-table">
          <thead>
            <tr>
              <th>元素 g</th>
              <th>生成子群 ⟨g⟩</th>
              <th>阶 ord(g)</th>
              <th>生成元？</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in analysis.rows" :key="row.el"
              :class="{ best: row.el === activeRow.el }"
              style="cursor:pointer"
              @click="selectedEl = row.el"
            >
              <td><b>{{ row.el }}</b></td>
              <td style="font-family:var(--vp-font-family-mono);font-size:12.5px">
                {{ '{ ' + row.subgroup.join(', ') + ' }' }}
              </td>
              <td>{{ row.order }}</td>
              <td>
                <span :class="row.isGenerator ? 'ok-c' : 'muted'">
                  {{ row.isGenerator ? '✓ 是' : '—' }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="out" style="margin-top:10px">
      <span class="lbl">当前元素 g = {{ activeRow.el }} 的逐次幂轨道</span>
      <div>
        <span v-for="(val, idx) in activeRow.subgroup" :key="idx">
          {{ formatPower(activeRow.el, idx) }} = <b>{{ val }}</b><span v-if="idx < activeRow.subgroup.length - 1"> → </span>
        </span>
        → {{ formatPower(activeRow.el, activeRow.order) }} = <b>{{ preset.kind === 'add' ? 0 : 1 }}</b>（回到单位元！）
      </div>
    </div>
  </Widget>
</template>
