<script setup lang="ts">
import { ref, computed } from 'vue'
import { strToBytes, bytesToAscii, hex, randInt } from '../lib/l07'

interface Preset {
  label: string
  orig: string
  target: string
  hint: string
}

const PRESETS: Preset[] = [
  {
    label: '转账金额篡改',
    orig: 'PAY BOB  $100',
    target: 'PAY BOB  $999',
    hint: 'Eve 不知道密钥 k，但知道格式是 “PAY BOB  $___” 且原金额为 $100。她算出 Δ = m ⊕ m′，把 c′ = c ⊕ Δ 发给 Bob。'
  },
  {
    label: '收款人篡改',
    orig: 'PAY BOB  $100',
    target: 'PAY EVE  $100',
    hint: '只篡改姓名字段对应的 3 个字节，其余字节 Δ = 00，Bob 解密后格式完全工整，丝毫不起疑。'
  },
  {
    label: '权限位翻转',
    orig: 'ALLOW=NO ;U=7',
    target: 'ALLOW=OK!;U=7',
    hint: '就算整条消息用完美保密的 OTP 加密，只要格式已知，敌手依然能精准把 “NO ” 改成 “OK!”。'
  }
]

const presetIdx = ref(0)
const origText = ref(PRESETS[0].orig)
const targetText = ref(PRESETS[0].target)
// 固定初始密钥流种子，避免 SSR 水合不一致；点“换密钥”再随机
const keySeed = ref(0x4a7f2c91)

function applyPreset(i: number) {
  presetIdx.value = i
  origText.value = PRESETS[i].orig
  targetText.value = PRESETS[i].target
}

function newKey() {
  keySeed.value = randInt(30) ^ 0x13579bdf
}

const len = computed(() => Math.max(origText.value.length, targetText.value.length, 1))
const origBytes = computed(() => strToBytes(origText.value.padEnd(len.value, ' ')))
const targetBytes = computed(() => strToBytes(targetText.value.padEnd(len.value, ' ')))

const keyBytes = computed(() => {
  const out: number[] = []
  let s = keySeed.value >>> 0
  for (let i = 0; i < len.value; i++) {
    s = (Math.imul(s ^ (i + 1), 0x45d9f3b) ^ (s >>> 13)) >>> 0
    out.push((s >>> 8) & 0xff)
  }
  return out
})

const cBytes = computed(() => origBytes.value.map((b, i) => b ^ keyBytes.value[i]))
const deltaBytes = computed(() => origBytes.value.map((b, i) => b ^ targetBytes.value[i]))
const cPrimeBytes = computed(() => cBytes.value.map((b, i) => b ^ deltaBytes.value[i]))
const decBytes = computed(() => cPrimeBytes.value.map((b, i) => b ^ keyBytes.value[i]))
const changedCount = computed(() => deltaBytes.value.filter(d => d !== 0).length)
const bobText = computed(() => bytesToAscii(decBytes.value))
const looksValid = computed(() => decBytes.value.every(b => b >= 32 && b <= 126))
</script>

<template>
  <Widget title="加密 ≠ 完整性：OTP 定点篡改实验">
    <p class="widget-note">
      Alice 与 Bob 共享一次性密钥流 k，用 c = m ⊕ k 加密。Eve <b>完全不知道 k</b>，却可以任选差分掩码 Δ = m ⊕ m′，把密文改成 c′ = c ⊕ Δ。
      Bob 解密得到 c′ ⊕ k = (m ⊕ k ⊕ Δ) ⊕ k = m′，消息依然格式工整。
    </p>
    <div class="ctrl">
      <div class="seg">
        <button v-for="(p, i) in PRESETS" :key="p.label" :class="{ on: presetIdx === i }" @click="applyPreset(i)">
          {{ p.label }}
        </button>
      </div>
      <button class="btn" @click="newKey">换一把随机密钥 k</button>
    </div>

    <div class="inputs">
      <label>
        <span>Alice 原消息 m</span>
        <input v-model="origText" type="text" maxlength="16" />
      </label>
      <label>
        <span>Eve 目标消息 m′（等长）</span>
        <input v-model="targetText" type="text" maxlength="16" />
      </label>
    </div>

    <div class="table-wrap">
      <table class="mini-table mono-tbl">
        <thead>
          <tr>
            <th>字段</th>
            <th v-for="i in len" :key="i">#{{ i }}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="rlbl">原明文 m</td>
            <td v-for="(b, i) in origBytes" :key="'m' + i">
              <code>{{ bytesToAscii([b]) }}</code><small>{{ hex(b, 8) }}</small>
            </td>
          </tr>
          <tr>
            <td class="rlbl">密钥 k（保密）</td>
            <td v-for="(b, i) in keyBytes" :key="'k' + i" class="muted-cell">
              <small>{{ hex(b, 8) }}</small>
            </td>
          </tr>
          <tr>
            <td class="rlbl">原密文 c = m ⊕ k</td>
            <td v-for="(b, i) in cBytes" :key="'c' + i">
              <small>{{ hex(b, 8) }}</small>
            </td>
          </tr>
          <tr>
            <td class="rlbl">Eve 掩码 Δ = m ⊕ m′</td>
            <td v-for="(d, i) in deltaBytes" :key="'d' + i" :class="{ hit: d !== 0 }">
              <small>{{ hex(d, 8) }}</small>
            </td>
          </tr>
          <tr>
            <td class="rlbl">篡改密文 c′ = c ⊕ Δ</td>
            <td v-for="(b, i) in cPrimeBytes" :key="'cp' + i" :class="{ hit: deltaBytes[i] !== 0 }">
              <small>{{ hex(b, 8) }}</small>
            </td>
          </tr>
          <tr>
            <td class="rlbl">Bob 解密 c′ ⊕ k</td>
            <td v-for="(b, i) in decBytes" :key="'dec' + i" :class="{ badcell: deltaBytes[i] !== 0 }">
              <code>{{ bytesToAscii([b]) }}</code><small>{{ hex(b, 8) }}</small>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="out prose" style="margin-top:10px">
      Bob 收到并解密出：<code>{{ bobText }}</code>
      —
      <b :class="changedCount > 0 ? 'bad-c' : 'ok-c'">
        {{ changedCount === 0 ? '尚未修改任何字节' : (looksValid ? `篡改了 ${changedCount} 个字节，格式完全正常，Bob 毫无察觉！` : `篡改了 ${changedCount} 个字节`) }}
      </b>
    </div>
    <p class="widget-note" style="margin:8px 0 0">
      {{ PRESETS[presetIdx].hint }} 注意：点击“换一把随机密钥 k”，c 和 c′ 全都变了，但 Δ 和 Bob 解出的 m′ <b>丝毫不受密钥影响</b>。
    </p>
  </Widget>
</template>

<style scoped>
.inputs { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 10px 0; }
.inputs label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--ink-2); }
.inputs input {
  font: 14px var(--vp-font-family-mono); color: var(--ink); background: var(--vp-c-bg);
  border: 1px solid var(--line); border-radius: 8px; padding: 6px 10px;
}
.table-wrap { overflow-x: auto; border: 1px solid var(--line); border-radius: 8px; }
.mono-tbl th, .mono-tbl td { text-align: center; padding: 5px 6px; font-family: var(--vp-font-family-mono); white-space: nowrap; }
.mono-tbl td.rlbl { text-align: left; font-family: var(--vp-font-family-base); font-weight: 600; color: var(--ink-2); background: var(--bg2); }
.mono-tbl td code { display: block; font-size: 13.5px; color: var(--ink); }
.mono-tbl td small { display: block; font-size: 10.5px; color: var(--ink-3); }
.mono-tbl td.muted-cell small { color: var(--ink-3); opacity: .75; }
.mono-tbl td.hit { background: var(--accent-soft); }
.mono-tbl td.hit small { color: var(--accent); font-weight: 700; }
.mono-tbl td.badcell { background: var(--warn-bg); }
.mono-tbl td.badcell code, .mono-tbl td.badcell small { color: var(--warn); font-weight: 700; }
@media (max-width: 640px) { .inputs { grid-template-columns: 1fr; } }
</style>
