<script setup lang="ts">
import { ref, computed } from 'vue'
import { gcd, mod, modInv, modPow, crtTwo } from '../lib/l10b'

const PRIME_PAIRS = [
  { p: 11, q: 13, label: 'p=11, q=13 (N=143)' },
  { p: 17, q: 23, label: 'p=17, q=23 (N=391)' },
  { p: 29, q: 37, label: 'p=29, q=37 (N=1073)' },
  { p: 61, q: 53, label: 'p=61, q=53 (N=3233)' }
]

const pairIdx = ref(0)
const p = computed(() => PRIME_PAIRS[pairIdx.value].p)
const q = computed(() => PRIME_PAIRS[pairIdx.value].q)
const N = computed(() => p.value * q.value)
const phiN = computed(() => (p.value - 1) * (q.value - 1))

const validEs = computed(() => {
  const candidates = [3, 5, 7, 11, 13, 17, 19, 23, 29, 31]
  return candidates.filter((e) => e < phiN.value && gcd(e, phiN.value) === 1).slice(0, 6)
})

const eVal = ref(7)
const challengeY = ref(85)
const bruteResult = ref<{ x: number; tries: number } | null>(null)
const showCrtAccel = ref(false)
const showReduction = ref(false)

function changePair(idx: number) {
  pairIdx.value = idx
  const firstE = validEs.value[0] ?? 3
  eVal.value = firstE
  // 选取一个确定性合法 y in Z_N*
  let cand = Math.floor(N.value * 0.59)
  while (gcd(cand, N.value) !== 1) cand++
  challengeY.value = cand
  bruteResult.value = null
}

function randomY() {
  let cand = 2 + Math.floor(Math.random() * (N.value - 3))
  while (gcd(cand, N.value) !== 1) {
    cand = 2 + ((cand + 1) % (N.value - 2))
  }
  challengeY.value = cand
  bruteResult.value = null
}

const dVal = computed(() => modInv(eVal.value, phiN.value) ?? 0)
const trueX = computed(() => modPow(challengeY.value, dVal.value, N.value))
const verifyY = computed(() => modPow(trueX.value, eVal.value, N.value))

// CRT 加速求 y^d mod N
const crtSteps = computed(() => {
  const dp = mod(dVal.value, p.value - 1)
  const dq = mod(dVal.value, q.value - 1)
  const yp = mod(challengeY.value, p.value)
  const yq = mod(challengeY.value, q.value)
  const xp = modPow(yp, dp, p.value)
  const xq = modPow(yq, dq, q.value)
  const merged = crtTwo(p.value, q.value, xp, xq)
  return { dp, dq, yp, yq, xp, xq, x: merged?.x ?? trueX.value }
})

function runBruteForce() {
  let tries = 0
  for (let cand = 1; cand < N.value; cand++) {
    if (gcd(cand, N.value) !== 1) continue
    tries++
    if (modPow(cand, eVal.value, N.value) === challengeY.value) {
      bruteResult.value = { x: cand, tries }
      return
    }
  }
}
</script>

<template>
  <Widget title="大整数分解与 RSA 陷门实验室（含 CRT 加速与分解规约）">
    <p class="widget-note">
      对比 <b>RSA-inv 公开敌手视角</b>（只知 N, e, y，求 x 使 xᵉ ≡ y mod N）与 <b>陷门持有者视角</b>（知晓因子 p, q ⇒ 算出 φ(N) 与私钥 d = e⁻¹ mod φ(N) ⇒ 一步开 e 次根）。
    </p>

    <div class="ctrl">
      <div class="seg">
        <button
          v-for="(pr, i) in PRIME_PAIRS" :key="pr.label"
          :class="{ on: pairIdx === i }"
          @click="changePair(i)"
        >{{ pr.label }}</button>
      </div>
    </div>

    <div class="ctrl">
      <label>公钥指数 e（需满足 gcd(e, φ(N)) = 1）：
        <select v-model.number="eVal" @change="bruteResult = null">
          <option v-for="c in validEs" :key="c" :value="c">{{ c }}</option>
        </select>
      </label>
      <button class="btn" @click="randomY">重新随机采样 y ∈ Z<sub>N</sub>*</button>
      <button class="btn primary" @click="runBruteForce">无陷门敌手：穷举求 e 次根 x</button>
    </div>

    <div class="two-col" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:10px 0">
      <div class="out prose">
        <span class="lbl">公开信息（敌手 A 所见）</span>
        <div>模数 <b>N = {{ N }}</b>，公钥指数 <b>e = {{ eVal }}</b></div>
        <div>随机挑战 <b>y = {{ challengeY }}</b> ∈ Z<sub>{{ N }}</sub>*</div>
        <div>目标：求 x ∈ Z<sub>{{ N }}</sub>* 使 x<sup>{{ eVal }}</sup> ≡ {{ challengeY }} (mod {{ N }})</div>
        <div style="margin-top:6px">
          <span v-if="bruteResult" class="bad-c">
            穷举尝试 <b>{{ bruteResult.tries }}</b> 个群元素后找到 x = <b>{{ bruteResult.x }}</b>
          </span>
          <span v-else class="muted">尚不知 p, q 与 d，点击上方按钮体验无陷门穷举代价</span>
        </div>
      </div>

      <div class="out prose">
        <span class="lbl">秘密陷门（GenRSA 持有者所见）</span>
        <div>因子分解 <b>p = {{ p }}, q = {{ q }}</b> ⇒ φ(N) = {{ p - 1 }}×{{ q - 1 }} = <b>{{ phiN }}</b></div>
        <div>私钥 <b>d = {{ eVal }}⁻¹ mod {{ phiN }} = {{ dVal }}</b>（校验 e·d mod φ(N) = {{ mod(eVal * dVal, phiN) }}）</div>
        <div>直接开根：<b class="ok-c">x = {{ challengeY }}<sup>{{ dVal }}</sup> mod {{ N }} = {{ trueX }}</b></div>
        <div class="muted" style="font-size:12.5px">回代校验：{{ trueX }}<sup>{{ eVal }}</sup> mod {{ N }} = {{ verifyY }} ✓</div>
      </div>
    </div>

    <div class="ctrl">
      <button class="btn" @click="showCrtAccel = !showCrtAccel">
        {{ showCrtAccel ? '收起' : '展开' }} CRT 加速求 yᵈ mod N（串联 Part 1）
      </button>
      <button class="btn" @click="showReduction = !showReduction">
        {{ showReduction ? '收起' : '展开' }} 规约演示：攻破分解 ⇒ 攻破 RSA
      </button>
    </div>

    <div v-if="showCrtAccel" class="out prose" style="margin-bottom:10px">
      <span class="lbl">CRT 加速 RSA 解密（真实密码库如 OpenSSL 的标准做法）</span>
      <div>① 由费马小定理先降指数：d<sub>p</sub> = d mod (p−1) = {{ dVal }} mod {{ p - 1 }} = <b>{{ crtSteps.dp }}</b>，d<sub>q</sub> = d mod (q−1) = {{ dVal }} mod {{ q - 1 }} = <b>{{ crtSteps.dq }}</b></div>
      <div>② 在两个半长模数下并行做模幂：x<sub>p</sub> = {{ crtSteps.yp }}<sup>{{ crtSteps.dp }}</sup> mod {{ p }} = <b>{{ crtSteps.xp }}</b>，x<sub>q</sub> = {{ crtSteps.yq }}<sup>{{ crtSteps.dq }}</sup> mod {{ q }} = <b>{{ crtSteps.xq }}</b></div>
      <div>③ 用 CRT 逆映射合并 ({{ crtSteps.xp }}, {{ crtSteps.xq }}) ↔ <b class="ok-c">x = {{ crtSteps.x }}</b>（与直接计算完全一致，大数下速度提升约 4 倍！）</div>
    </div>

    <div v-if="showReduction" class="out prose">
      <span class="lbl">假设强弱关系：RSA 假设 ⇒ 大整数分解假设（即“若能分解 N，则必能攻破 RSA”）</span>
      <div>设存在 PPT 算法 F 能分解 N：</div>
      <div>1. RSA 敌手收到 (N={{ N }}, e={{ eVal }}, y={{ challengeY }}) 后，调用 F({{ N }}) 得到非平凡因子 ({{ p }}, {{ q }})；</div>
      <div>2. 立即计算 φ(N) = ({{ p }}−1)({{ q }}−1) = {{ phiN }}；</div>
      <div>3. 用扩展欧几里得求 d = {{ eVal }}⁻¹ mod {{ phiN }} = {{ dVal }}；</div>
      <div>4. 计算并输出 x = y<sup>d</sup> mod N = <b>{{ trueX }}</b>，以相同成功率攻破 RSA-inv！</div>
      <div class="muted" style="margin-top:4px;font-size:12.5px">⚠️ 反向规约（仅凭“能开 e 次根”能否分解 N）至今仍是著名公开难题，故目前 RSA 假设严格意义上可能比分解假设更强。</div>
    </div>
  </Widget>
</template>
