<script setup lang="ts">
import { ref, computed } from 'vue'
import { toyPrfStr, hex } from '../lib/l07'

// 域扩展 Trial 1 / Trial 2 / Trial 3 攻击实验室
type Trial = 1 | 2 | 3

const KEY = 0x7c3e91ab
const trial = ref<Trial>(1)

const MSG_A = ['SEND', '$100', 'TO_B']
const MSG_B = ['PAY!', '$999', 'TO_E']

function blockTag(tr: Trial, d: number, idx1: number, blk: string): string {
  if (tr === 1) return hex(toyPrfStr(KEY, blk, 16), 16)
  if (tr === 2) return hex(toyPrfStr(KEY, `${idx1}|${blk}`, 16), 16)
  return hex(toyPrfStr(KEY, `${d}|${idx1}|${blk}`, 16), 16)
}

const authA = computed(() => MSG_A.map((m, i) => ({ m, t: blockTag(trial.value, MSG_A.length, i + 1, m) })))
const authB = computed(() => MSG_B.map((m, i) => ({ m, t: blockTag(trial.value, MSG_B.length, i + 1, m) })))

// 当前敌手拼出的伪造序列
const forged = ref<{ m: string; t: string; src: string }[]>([])

function initDefaultForge(tr: Trial) {
  if (tr === 1) {
    // 块重排：交换第 1、3 块
    forged.value = [
      { ...authA.value[2], src: 'M 的第 3 块' },
      { ...authA.value[1], src: 'M 的第 2 块' },
      { ...authA.value[0], src: 'M 的第 1 块' }
    ]
  } else if (tr === 2) {
    // 截断：只保留前 2 块
    forged.value = [
      { ...authA.value[0], src: 'M 的第 1 块' },
      { ...authA.value[1], src: 'M 的第 2 块' }
    ]
  } else {
    // 混拼：M 的第 1 块 + M' 的第 2、3 块
    forged.value = [
      { ...authA.value[0], src: 'M 的第 1 块' },
      { ...authB.value[1], src: 'M′ 的第 2 块' },
      { ...authB.value[2], src: 'M′ 的第 3 块' }
    ]
  }
}

// 初始化默认展示 Trial 1 的重排
initDefaultForge(1)

function pickTrial(tr: Trial) {
  trial.value = tr
  initDefaultForge(tr)
}

function tryReorder() {
  forged.value = [
    { ...authA.value[2], src: 'M 的第 3 块' },
    { ...authA.value[1], src: 'M 的第 2 块' },
    { ...authA.value[0], src: 'M 的第 1 块' }
  ]
}

function tryTruncate() {
  forged.value = [
    { ...authA.value[0], src: 'M 的第 1 块' },
    { ...authA.value[1], src: 'M 的第 2 块' }
  ]
}

function tryMixMatch() {
  forged.value = [
    { ...authA.value[0], src: 'M 的第 1 块' },
    { ...authB.value[1], src: 'M′ 的第 2 块' },
    { ...authB.value[2], src: 'M′ 的第 3 块' }
  ]
}

const verification = computed(() => {
  const d = forged.value.length
  const perBlock = forged.value.map((item, idx) => {
    const expected = blockTag(trial.value, d, idx + 1, item.m)
    return { ...item, expected, pass: item.t === expected }
  })
  const allPass = perBlock.length > 0 && perBlock.every(x => x.pass)
  const msgStr = forged.value.map(x => x.m).join('||')
  const isNew = msgStr !== MSG_A.join('||') && msgStr !== MSG_B.join('||')
  return { perBlock, allPass, isNew, forgedOk: allPass && isNew }
})

const formulaText = computed(() => {
  if (trial.value === 1) return 'tᵢ = MAC_k(mᵢ)（无块号、无长度）'
  if (trial.value === 2) return 'tᵢ = MAC_k(i ‖ mᵢ)（加入块序号 i，防重排）'
  return 'tᵢ = MAC_k(d ‖ i ‖ mᵢ)（加入总块数 d 与序号 i，防重排与截断）'
})
</script>

<template>
  <Widget title="域扩展试错实验：Trial 1 / 2 / 3 为何逐一失守">
    <p class="widget-note">
      手头只有定长 MAC<sub>k</sub>，把长消息切块逐块认证行不行？依次尝试三种常见攻击（块重排、截断、混拼），看每种方案在哪个环节露馅。
    </p>
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: trial === 1 }" @click="pickTrial(1)">Trial 1：逐块独立</button>
        <button :class="{ on: trial === 2 }" @click="pickTrial(2)">Trial 2：加序号 i</button>
        <button :class="{ on: trial === 3 }" @click="pickTrial(3)">Trial 3：加长度 d 与 i</button>
      </div>
    </div>

    <div class="out prose" style="margin-bottom:10px">
      当前方案公式：<code>{{ formulaText }}</code>
    </div>

    <div class="known-grid">
      <div class="known-box">
        <div class="sub">已观察到的合法消息 M（d = 3）</div>
        <div class="blk-row">
          <div v-for="(item, i) in authA" :key="'a' + i" class="bcard a">
            <small>块 {{ i + 1 }}</small>
            <b>{{ item.m }}</b>
            <code>t{{ i + 1 }}={{ item.t }}</code>
          </div>
        </div>
      </div>
      <div v-if="trial === 3" class="known-box">
        <div class="sub">第二条已观察到的等长消息 M′（d = 3）</div>
        <div class="blk-row">
          <div v-for="(item, i) in authB" :key="'b' + i" class="bcard b">
            <small>块 {{ i + 1 }}</small>
            <b>{{ item.m }}</b>
            <code>t′{{ i + 1 }}={{ item.t }}</code>
          </div>
        </div>
      </div>
    </div>

    <div class="ctrl" style="margin-top:12px">
      <span style="font-size:13px;color:var(--ink-2)">选择攻击手法：</span>
      <button class="btn" @click="tryReorder">🔀 块重排攻击</button>
      <button class="btn" @click="tryTruncate">✂️ 截断攻击</button>
      <button class="btn" :disabled="trial !== 3" @click="tryMixMatch">🧩 混拼攻击（需两条消息）</button>
    </div>

    <div class="sub" style="margin-top:8px">敌手拼出的伪造对 ⟨M*, T*⟩ 及接收方逐块验证：</div>
    <div class="blk-row" style="margin-top:6px">
      <div v-for="(b, i) in verification.perBlock" :key="'f' + i" class="bcard" :class="b.pass ? 'ok' : 'fail'">
        <small>新位置 i={{ i + 1 }}（来自{{ b.src }}）</small>
        <b>{{ b.m }}</b>
        <code>给出: {{ b.t }}</code>
        <code>期望: {{ b.expected }} {{ b.pass ? '✓' : '✗' }}</code>
      </div>
    </div>

    <div class="out prose" style="margin-top:10px">
      验证结果：
      <b :class="verification.forgedOk ? 'bad-c' : 'ok-c'">
        {{
          verification.forgedOk
            ? `伪造成功！新消息 “${forged.map(x => x.m).join(' | ')}” 全部块均通过验证，方案不安全！`
            : '被拦截！至少有一块的期望标签与给出标签不匹配，该攻击对当前方案无效。'
        }}
      </b>
    </div>
    <p class="widget-note" style="margin:8px 0 0">
      小结：Trial 1 怕重排；Trial 2 怕截断；Trial 3 怕等长消息之间的混拼。即便再加随机“消息编号 r”修补 Trial 3，标签长度仍与消息成正比——工程上需要<b>定长标签</b>的 CBC-MAC。
    </p>
  </Widget>
</template>

<style scoped>
.known-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
.known-box { border: 1px solid var(--line); border-radius: 9px; padding: 10px 12px; background: var(--vp-c-bg); }
.sub { font-size: 13px; font-weight: 700; color: var(--ink-2); }
.blk-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; }
.bcard {
  display: flex; flex-direction: column; gap: 2px; min-width: 112px; padding: 7px 10px;
  border: 1.5px solid var(--line); border-radius: 8px; background: var(--paper); font-size: 12.5px;
}
.bcard small { font-size: 11px; color: var(--ink-3); }
.bcard b { font: 700 14px var(--vp-font-family-mono); color: var(--ink); }
.bcard code { font: 11.5px var(--vp-font-family-mono); color: var(--ink-2); }
.bcard.a { border-color: var(--prin); background: var(--prin-bg); }
.bcard.b { border-color: var(--exam); background: var(--exam-bg); }
.bcard.ok { border-color: var(--warn); background: var(--warn-bg); }
.bcard.ok code { color: var(--warn); font-weight: 600; }
.bcard.fail { border-color: var(--ex); background: var(--ex-bg); }
.bcard.fail code { color: var(--ex); }
.btn:disabled { opacity: .45; cursor: not-allowed; }
</style>
