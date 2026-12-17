<script setup lang="ts">
import { ref, computed } from 'vue'
import { modPow, legendreSymbol, discreteLogSmall } from '../lib/l10b'

const tab = ref<'rel' | 'ddh' | 'calc'>('rel')

// ===== 页签 1：DLog / CDH / DDH 规约关系 =====
type RelKey = 'dlog_cdh' | 'cdh_ddh' | 'reverse'
const relPick = ref<RelKey>('dlog_cdh')

const REL_INFO: Record<RelKey, { title: string; body: string }> = {
  dlog_cdh: {
    title: '规约 1：若能解 DLog，则必能解 CDH（逆否命题：CDH 困难 ⇒ DLog 困难）',
    body: '构造 CDH 敌手 B：收到 (G, q, g, h₁=gˣ, h₂=gʸ) 后，调用 DLog 求解器输入 (G, q, g, h₁) 得到离散对数 x；随后 B 直接计算并输出 h₂ˣ = (gʸ)ˣ = gˣʸ。因此解 DLog 至少不比解 CDH 更容易，CDH 假设强于（或等价于）DLog 假设。'
  },
  cdh_ddh: {
    title: '规约 2：若能解 CDH，则必能解 DDH（逆否命题：DDH 困难 ⇒ CDH 困难）',
    body: '构造 DDH 区分器 D：收到挑战元组 (G, q, g, h₁=gˣ, h₂=gʸ, T) 后，调用 CDH 求解器输入 (G, q, g, h₁, h₂) 算出真正的值 h* = gˣʸ；若 h* = T 则输出 1（判定为真实 DH 元组），否则输出 0（判定为随机元组）。（随机元素 gᶻ 撞上 gˣʸ 的概率仅为 1/q，可忽略。）因此 DDH 是三者中最强的假设！'
  },
  reverse: {
    title: '反向等价性：至今仍是公开难题（且某些群上严格不等价！）',
    body: '一般群上，已知 DDH 严格比 CDH/DLog 更容易攻破的明确例子：例如整个乘法群 Z_p*（阶为偶数 p−1，可用勒让德符号攻破 DDH，但 DLog 与 CDH 仍被认为困难），以及配对友好椭圆曲线（双线性映射 e(gˣ,gʸ)=e(g,g)ˣʸ 可直接判定 DDH，构成“Gap-DH 群”）。至于 CDH 与 DLog 是否等价，一般群上仍未证明。'
  }
}

// ===== 页签 2：DDH 区分挑战与偶阶群陷阱 =====
const ddhGroupKind = ref<'full' | 'qr'>('full')
// p = 23 是安全素数（p = 2*11 + 1）：
// full: Z_23* (阶 q = 22, 生成元 g = 5) — 偶数阶，DDH 不安全！
// qr:   QR_23 = <4> (阶 q = 11, 生成元 g = 4) — 素数阶子群，DDH 安全！
const ddhP = 23
const ddhG = computed(() => (ddhGroupKind.value === 'full' ? 5 : 4))
const ddhOrder = computed(() => (ddhGroupKind.value === 'full' ? 22 : 11))

// 确定性初始挑战（SSR 安全）
const ddhX = ref(7)
const ddhY = ref(9)
const ddhZ = ref(4)
const ddhBit = ref<0 | 1>(1) // 1 = real g^{xy}, 0 = random g^z
const userGuess = ref<0 | 1 | null>(null)
const ddhStats = ref({ total: 0, right: 0 })

const ddhGx = computed(() => modPow(ddhG.value, ddhX.value, ddhP))
const ddhGy = computed(() => modPow(ddhG.value, ddhY.value, ddhP))
const ddhReal = computed(() => modPow(ddhG.value, (ddhX.value * ddhY.value) % ddhOrder.value, ddhP))
const ddhRand = computed(() => modPow(ddhG.value, ddhZ.value, ddhP))
const ddhT = computed(() => (ddhBit.value === 1 ? ddhReal.value : ddhRand.value))

// 勒让德符号分析（仅对 Z_p* 有效）
const legInfo = computed(() => {
  const lGx = legendreSymbol(ddhGx.value, ddhP)
  const lGy = legendreSymbol(ddhGy.value, ddhP)
  const lT = legendreSymbol(ddhT.value, ddhP)
  // 在 Z_p* 中，g 是原根（非二次剩余），所以 g^k 是二次剩余 ⟺ k 为偶数
  // 因此 x*y 为偶数 ⟺ x 为偶 或 y 为偶 ⟺ lGx === 1 || lGy === 1
  const expectedRealLeg = lGx === 1 || lGy === 1 ? 1 : -1
  const attackGuess: 0 | 1 = lT === expectedRealLeg ? 1 : 0
  return { lGx, lGy, lT, expectedRealLeg, attackGuess }
})

function switchDdhGroup(kind: 'full' | 'qr') {
  ddhGroupKind.value = kind
  ddhX.value = 3
  ddhY.value = 5
  ddhZ.value = 2
  ddhBit.value = 1
  userGuess.value = null
}

function nextChallenge() {
  const q = ddhOrder.value
  ddhX.value = Math.floor(Math.random() * q)
  ddhY.value = Math.floor(Math.random() * q)
  ddhZ.value = Math.floor(Math.random() * q)
  ddhBit.value = Math.random() < 0.5 ? 1 : 0
  userGuess.value = null
}

function submitGuess(b: 0 | 1) {
  if (userGuess.value !== null) return
  userGuess.value = b
  ddhStats.value.total++
  if (b === ddhBit.value) ddhStats.value.right++
}

// ===== 页签 3：数值沙盒 =====
const calcP = ref(23)
const calcG = ref(4) // QR_23 生成元，阶 11
const calcQ = ref(11)
const calcX = ref(4)
const calcY = ref(7)
const calcZ = ref(9)

const CALC_GROUPS = [
  { p: 23, g: 4, q: 11, label: 'QR₂₃ (q=11, g=4, 素数阶)' },
  { p: 23, g: 5, q: 22, label: 'Z₂₃* (q=22, g=5, 全群)' },
  { p: 47, g: 4, q: 23, label: 'QR₄₇ (q=23, g=4, 素数阶)' }
]
const calcGroupIdx = ref(0)

function setCalcGroup(i: number) {
  calcGroupIdx.value = i
  calcP.value = CALC_GROUPS[i].p
  calcG.value = CALC_GROUPS[i].g
  calcQ.value = CALC_GROUPS[i].q
  calcX.value = Math.min(calcX.value, calcQ.value - 1)
  calcY.value = Math.min(calcY.value, calcQ.value - 1)
  calcZ.value = Math.min(calcZ.value, calcQ.value - 1)
}

const cGx = computed(() => modPow(calcG.value, calcX.value, calcP.value))
const cGy = computed(() => modPow(calcG.value, calcY.value, calcP.value))
const cGxy = computed(() => modPow(calcG.value, (calcX.value * calcY.value) % calcQ.value, calcP.value))
const cGz = computed(() => modPow(calcG.value, calcZ.value, calcP.value))
const cDlogCheck = computed(() => discreteLogSmall(calcG.value, cGx.value, calcP.value, calcQ.value))
</script>

<template>
  <Widget title="离散对数（DLog）与 Diffie-Hellman（CDH / DDH）互动实验室">
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: tab === 'rel' }" @click="tab = 'rel'">① 三大假设强弱与规约图谱</button>
        <button :class="{ on: tab === 'ddh' }" @click="tab = 'ddh'">② DDH 区分游戏与 Zₚ* 陷阱</button>
        <button :class="{ on: tab === 'calc' }" @click="tab = 'calc'">③ 群内数值沙盒</button>
      </div>
    </div>

    <!-- 页签 1：规约关系 -->
    <div v-if="tab === 'rel'">
      <p class="widget-note">
        点击下方关系图中的箭头或假设节点，查看三大循环群假设的严格规约方向。牢记口诀：<b>问题越容易解，假设越强（越容易被攻破）</b>。
      </p>
      <svg viewBox="0 0 640 155" style="width:100%;height:auto;display:block;margin:6px 0">
        <defs>
          <marker id="l10b-rel-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" style="fill:var(--accent)" />
          </marker>
          <marker id="l10b-rel-arr-dim" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" style="fill:var(--ink-3)" />
          </marker>
        </defs>

        <!-- 三个节点 -->
        <rect x="20" y="26" width="160" height="72" rx="10" style="fill:var(--warn-bg);stroke:var(--warn);stroke-width:1.6" />
        <text x="100" y="54" text-anchor="middle" font-size="14" font-weight="700" style="fill:var(--warn)">DDH 假设</text>
        <text x="100" y="74" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">区分 (gˣ, gʸ, gˣʸ) 与 gᶻ</text>
        <text x="100" y="90" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">假设最强 · 攻击最容易</text>

        <rect x="240" y="26" width="160" height="72" rx="10" style="fill:var(--prin-bg);stroke:var(--prin);stroke-width:1.6" />
        <text x="320" y="54" text-anchor="middle" font-size="14" font-weight="700" style="fill:var(--prin)">CDH 假设</text>
        <text x="320" y="74" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">由 (gˣ, gʸ) 计算 gˣʸ</text>
        <text x="320" y="90" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">强度居中</text>

        <rect x="460" y="26" width="160" height="72" rx="10" style="fill:var(--ex-bg);stroke:var(--ex);stroke-width:1.6" />
        <text x="540" y="54" text-anchor="middle" font-size="14" font-weight="700" style="fill:var(--ex)">DLog 假设</text>
        <text x="540" y="74" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">由 gˣ 计算离散对数 x</text>
        <text x="540" y="90" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">假设最弱 · 攻击最困难</text>

        <!-- 上方箭头：假设蕴含方向 DDH => CDH => DLog -->
        <g style="cursor:pointer" @click="relPick = 'cdh_ddh'">
          <line x1="184" y1="50" x2="234" y2="50" style="stroke:var(--accent);stroke-width:2.2" marker-end="url(#l10b-rel-arr)" />
          <text x="209" y="42" text-anchor="middle" font-size="11" font-weight="700" style="fill:var(--accent)">蕴含 ⇒</text>
        </g>
        <g style="cursor:pointer" @click="relPick = 'dlog_cdh'">
          <line x1="404" y1="50" x2="454" y2="50" style="stroke:var(--accent);stroke-width:2.2" marker-end="url(#l10b-rel-arr)" />
          <text x="429" y="42" text-anchor="middle" font-size="11" font-weight="700" style="fill:var(--accent)">蕴含 ⇒</text>
        </g>

        <!-- 下方虚线：反向未知 -->
        <g style="cursor:pointer" @click="relPick = 'reverse'">
          <line x1="234" y1="76" x2="184" y2="76" style="stroke:var(--ink-3);stroke-width:1.5;stroke-dasharray:4 3" marker-end="url(#l10b-rel-arr-dim)" />
          <text x="209" y="91" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">未必 ⇏</text>
          <line x1="454" y1="76" x2="404" y2="76" style="stroke:var(--ink-3);stroke-width:1.5;stroke-dasharray:4 3" marker-end="url(#l10b-rel-arr-dim)" />
          <text x="429" y="91" text-anchor="middle" font-size="10.5" style="fill:var(--ink-3)">未知 ?</text>
        </g>

        <text x="320" y="138" text-anchor="middle" font-size="11.5" style="fill:var(--ink-3)">
          等价规约方向：能解 DLog ⇒ 能解 CDH ⇒ 能解 DDH（反向一般未证明，且部分群上 DDH 已可多项式时间攻破）
        </text>
      </svg>

      <div class="ctrl">
        <div class="seg">
          <button :class="{ on: relPick === 'dlog_cdh' }" @click="relPick = 'dlog_cdh'">规约：解 DLog ⇒ 解 CDH</button>
          <button :class="{ on: relPick === 'cdh_ddh' }" @click="relPick = 'cdh_ddh'">规约：解 CDH ⇒ 解 DDH</button>
          <button :class="{ on: relPick === 'reverse' }" @click="relPick = 'reverse'">为何反向不等价？</button>
        </div>
      </div>

      <div class="out prose">
        <span class="lbl">{{ REL_INFO[relPick].title }}</span>
        <div>{{ REL_INFO[relPick].body }}</div>
      </div>
    </div>

    <!-- 页签 2：DDH 挑战与偶阶群陷阱 -->
    <div v-else-if="tab === 'ddh'">
      <p class="widget-note">
        对比在<b>整个 Z₂₃*（阶为偶数 22）</b>与<b>素数阶二次剩余子群 QR₂₃（阶为素数 11）</b>中玩 DDH 区分游戏：看看勒让德符号如何轻松击穿 Z₂₃*，却在素数阶子群中彻底失效！
      </p>
      <div class="ctrl">
        <div class="seg">
          <button :class="{ on: ddhGroupKind === 'full' }" @click="switchDdhGroup('full')">⚠️ 偶阶全群 Z₂₃* (q=22, g=5)</button>
          <button :class="{ on: ddhGroupKind === 'qr' }" @click="switchDdhGroup('qr')">✓ 素数阶子群 QR₂₃ (q=11, g=4)</button>
        </div>
        <button class="btn" @click="nextChallenge">换一道新挑战</button>
      </div>

      <div class="stats">
        <div class="stat"><b>g = {{ ddhG }} (mod 23)</b><span>公开生成元，群阶 q = {{ ddhOrder }}</span></div>
        <div class="stat"><b>gˣ = {{ ddhGx }}, &nbsp;gʸ = {{ ddhGy }}</b><span>公开 DH 两半</span></div>
        <div class="stat"><b style="color:var(--accent)">T = {{ ddhT }}</b><span>挑战目标：是 gˣʸ 还是随机 gᶻ？</span></div>
        <div class="stat"><b>{{ ddhStats.right }} / {{ ddhStats.total }}</b><span>你的区分战绩</span></div>
      </div>

      <div class="out prose" style="margin-bottom:10px">
        <span class="lbl">勒让德符号分析（计算 a<sup>(p−1)/2</sup> mod p ∈ {+1, −1}，无需知道 x, y！）</span>
        <div v-if="ddhGroupKind === 'full'">
          (gˣ / 23) = <b>{{ legInfo.lGx > 0 ? '+1 (x偶)' : '−1 (x奇)' }}</b>，
          (gʸ / 23) = <b>{{ legInfo.lGy > 0 ? '+1 (y偶)' : '−1 (y奇)' }}</b>
          ⇒ 真实 gˣʸ 的勒让德符号必为 <b>{{ legInfo.expectedRealLeg > 0 ? '+1 (xy偶)' : '−1 (xy奇)' }}</b>。<br>
          而当前挑战 (T / 23) = <b>{{ legInfo.lT > 0 ? '+1' : '−1' }}</b> ⇒
          <span :class="legInfo.lT !== legInfo.expectedRealLeg ? 'bad-c' : 'ok-c'">
            {{ legInfo.lT !== legInfo.expectedRealLeg
              ? '符号矛盾！T 绝不可能是 gˣʸ，100% 是随机 gᶻ！'
              : '符号吻合！推荐猜“真实 gˣʸ”（此策略在 Z_p* 上区分优势高达 1/2，二选一游戏胜率高达 75%，比瞎猜高 1/4！）' }}
          </span>
        </div>
        <div v-else>
          因为 QR₂₃ 里的<b>每一个元素</b>都是二次剩余，(gˣ/23) = (gʸ/23) = (T/23) = <b>+1</b> 恒成立！勒让德符号完全泄露不了任何奇偶性信息——这就是为什么 DDH 协议必须工作在<b>素数阶循环群</b>中。
        </div>
      </div>

      <div class="ctrl">
        <button class="btn primary" :disabled="userGuess !== null" @click="submitGuess(1)">我猜：T 是真实 gˣʸ</button>
        <button class="btn" :disabled="userGuess !== null" @click="submitGuess(0)">我猜：T 是随机 gᶻ</button>
        <span v-if="userGuess !== null" :class="userGuess === ddhBit ? 'ok-c' : 'bad-c'" style="font-weight:700;font-size:14px">
          {{ userGuess === ddhBit ? '猜对了！' : '猜错了！' }}
          （真相：x={{ ddhX }}, y={{ ddhY }} ⇒ 真 gˣʸ={{ ddhReal }}，随机 gᶻ={{ ddhRand }}，本题 T={{ ddhBit === 1 ? '真实 gˣʸ' : '随机 gᶻ' }}）
        </span>
      </div>
    </div>

    <!-- 页签 3：数值沙盒 -->
    <div v-else>
      <p class="widget-note">
        自由调整指数 x, y, z ∈ Z_q，同时观察 DLog、CDH、DDH 在同一个循环群里的具体输入与输出。
      </p>
      <div class="ctrl">
        <div class="seg">
          <button
            v-for="(gr, i) in CALC_GROUPS" :key="gr.label"
            :class="{ on: calcGroupIdx === i }"
            @click="setCalcGroup(i)"
          >{{ gr.label }}</button>
        </div>
      </div>
      <div class="ctrl">
        <label>x = <b>{{ calcX }}</b> <input v-model.number="calcX" type="range" min="1" :max="calcQ - 1"></label>
        <label>y = <b>{{ calcY }}</b> <input v-model.number="calcY" type="range" min="1" :max="calcQ - 1"></label>
        <label>z = <b>{{ calcZ }}</b> <input v-model.number="calcZ" type="range" min="1" :max="calcQ - 1"></label>
      </div>
      <div class="stats">
        <div class="stat"><b>h₁ = gˣ = {{ cGx }}</b><span>DLog：给定 {{ cGx }} 求 log_{{ calcG }} {{ cGx }} = {{ cDlogCheck }}</span></div>
        <div class="stat"><b>h₂ = gʸ = {{ cGy }}</b><span>另一方公开值</span></div>
        <div class="stat"><b class="ok-c">gˣʸ = {{ cGxy }}</b><span>CDH 目标（xy mod {{ calcQ }} = {{ (calcX * calcY) % calcQ }}）</span></div>
        <div class="stat"><b>gᶻ = {{ cGz }}</b><span>DDH 干扰项（随机群元素）</span></div>
      </div>
    </div>
  </Widget>
</template>
