<script setup lang="ts">
import { ref, computed } from 'vue'
import { DH_GROUPS, modPow, pickInRange } from '../lib/l11'

const tab = ref<'protocol' | 'game' | 'xor'>('protocol')
const groupId = ref(DH_GROUPS[0].id)
const x = ref(3)
const y = ref(7)
const step = ref(5) // 1..5 对应构造 10.2 的 5 个步骤

const grp = computed(() => DH_GROUPS.find(g => g.id === groupId.value) ?? DH_GROUPS[0])

function selectGroup(id: string) {
  groupId.value = id
  const g = DH_GROUPS.find(it => it.id === id) ?? DH_GROUPS[0]
  if (x.value >= g.q) x.value = Math.max(1, Math.min(3, g.q - 1))
  if (y.value >= g.q) y.value = Math.max(1, Math.min(7, g.q - 1))
}

const hA = computed(() => modPow(grp.value.g, x.value, grp.value.p))
const hB = computed(() => modPow(grp.value.g, y.value, grp.value.p))
const kA = computed(() => modPow(hB.value, x.value, grp.value.p))
const kB = computed(() => modPow(hA.value, y.value, grp.value.p))
const xyModQ = computed(() => (x.value * y.value) % grp.value.q)

let seedCounter = 101
function randomizeXY() {
  seedCounter += 17
  x.value = pickInRange(1, grp.value.q - 1, seedCounter)
  seedCounter += 29
  y.value = pickInRange(1, grp.value.q - 1, seedCounter)
  step.value = 5
}

// ===== 模式 B：KE-eav (修改版) 挑战游戏 =====
const gameRound = ref(1)
const gameX = ref(4)
const gameY = ref(6)
const gameZ = ref(9)
const gameB = ref<0 | 1>(0)
const guessed = ref<null | 0 | 1>(null)
const wins = ref(0)
const total = ref(0)

const GAME_GRP = DH_GROUPS[2]
const gameHA = computed(() => modPow(GAME_GRP.g, gameX.value, GAME_GRP.p))
const gameHB = computed(() => modPow(GAME_GRP.g, gameY.value, GAME_GRP.p))
const gameRealK = computed(() => modPow(GAME_GRP.g, (gameX.value * gameY.value) % GAME_GRP.q, GAME_GRP.p))
const gameRandK = computed(() => modPow(GAME_GRP.g, gameZ.value, GAME_GRP.p))
const challengeK = computed(() => (gameB.value === 0 ? gameRealK.value : gameRandK.value))

function nextChallenge() {
  gameRound.value++
  const base = gameRound.value * 97 + 13
  gameX.value = pickInRange(2, GAME_GRP.q - 2, base)
  gameY.value = pickInRange(2, GAME_GRP.q - 2, base + 31)
  let z = pickInRange(1, GAME_GRP.q - 1, base + 67)
  const xy = (gameX.value * gameY.value) % GAME_GRP.q
  if (z === xy) z = (z % (GAME_GRP.q - 1)) + 1
  gameZ.value = z
  gameB.value = (pickInRange(0, 1, base + 109) as 0 | 1)
  guessed.value = null
}

function submitGuess(bPrime: 0 | 1) {
  if (guessed.value !== null) return
  guessed.value = bPrime
  total.value++
  if (bPrime === gameB.value) wins.value++
}

// ===== 模式 C：三轮 XOR 密钥交换经典反例 =====
const xorK = ref(0b10110101)
const xorR = ref(0b01101010)
const xorT = ref(0b11001101)
const xorCracked = ref(false)

const toBin8 = (v: number) => (v & 0xff).toString(2).padStart(8, '0')
const xorS = computed(() => (xorK.value ^ xorR.value) & 0xff)
const xorU = computed(() => (xorS.value ^ xorT.value) & 0xff)
const xorW = computed(() => (xorU.value ^ xorR.value) & 0xff)
const xorBobK = computed(() => (xorW.value ^ xorT.value) & 0xff)
const xorEveK = computed(() => (xorS.value ^ xorU.value ^ xorW.value) & 0xff)

let xorSeed = 313
function randomizeXor() {
  xorSeed += 23
  xorK.value = pickInRange(1, 255, xorSeed)
  xorR.value = pickInRange(1, 255, xorSeed + 11)
  xorT.value = pickInRange(1, 255, xorSeed + 29)
  xorCracked.value = false
}
</script>

<template>
  <Widget title="Diffie–Hellman 密钥交换实验台 · KÊ-eav 游戏 · XOR 反例破译">
    <div class="ctrl">
      <div class="seg">
        <button :class="{ on: tab === 'protocol' }" @click="tab = 'protocol'">DH 协议分步计算</button>
        <button :class="{ on: tab === 'game' }" @click="tab = 'game'">安全实验 KÊ-eav 挑战</button>
        <button :class="{ on: tab === 'xor' }" @click="tab = 'xor'">反例：三轮 XOR 协议秒破</button>
      </div>
    </div>

    <!-- 模式 A：协议交互计算 -->
    <div v-if="tab === 'protocol'">
      <p class="widget-note">选择循环群 (G, q, g) 并调整双方私密指数 x、y，观察公开抄本与最终共享密钥如何不经保密信道自然汇合。</p>

      <div class="ctrl">
        <label>
          循环群选择
          <select :value="groupId" @change="selectGroup(($event.target as HTMLSelectElement).value)">
            <option v-for="g in DH_GROUPS" :key="g.id" :value="g.id">{{ g.label }}</option>
          </select>
        </label>
        <button class="btn" @click="randomizeXY">随机 x, y</button>
      </div>

      <div class="ctrl">
        <label>
          Alice 秘密指数 x ∈ Z<sub>q</sub> = <b>{{ x }}</b>
          <input v-model.number="x" type="range" min="1" :max="grp.q - 1">
        </label>
        <label>
          Bob 秘密指数 y ∈ Z<sub>q</sub> = <b>{{ y }}</b>
          <input v-model.number="y" type="range" min="1" :max="grp.q - 1">
        </label>
        <label>
          展示至第 <b>{{ step }}</b> / 5 步
          <input v-model.number="step" type="range" min="1" max="5">
        </label>
      </div>

      <svg viewBox="0 0 680 250" style="width:100%;height:auto;display:block;background:var(--vp-c-bg);border:1px solid var(--line);border-radius:10px">
        <defs>
          <marker id="l11dh-a" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 z" style="fill:var(--accent)" />
          </marker>
          <marker id="l11dh-b" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 z" style="fill:var(--prin)" />
          </marker>
        </defs>

        <!-- Alice 面板 -->
        <rect x="18" y="18" width="188" height="214" rx="12" style="fill:var(--paper);stroke:var(--accent);stroke-width:1.6" />
        <text x="112" y="42" text-anchor="middle" font-size="15" font-weight="700" style="fill:var(--accent)">Alice</text>
        <text x="32" y="70" font-size="12" style="fill:var(--ink-2)">① (G, q={{ grp.q }}, g={{ grp.g }})</text>
        <text v-if="step >= 2" x="32" y="96" font-size="12" font-weight="600" style="fill:var(--warn)">② 私密 x = {{ x }}</text>
        <text v-if="step >= 2" x="32" y="118" font-size="12" style="fill:var(--ink)">h_A = {{ grp.g }}^{{ x }} mod {{ grp.p }} = {{ hA }}</text>
        <line x1="30" y1="168" x2="194" y2="168" style="stroke:var(--line);stroke-dasharray:3 3" />
        <text v-if="step >= 5" x="32" y="192" font-size="12" style="fill:var(--ink-2)">⑤ k_A = h_B^x = {{ hB }}^{{ x }} mod {{ grp.p }}</text>
        <text v-if="step >= 5" x="112" y="216" text-anchor="middle" font-size="15" font-weight="700" style="fill:var(--ex)">k_A = {{ kA }}</text>

        <!-- Bob 面板 -->
        <rect x="474" y="18" width="188" height="214" rx="12" style="fill:var(--paper);stroke:var(--prin);stroke-width:1.6" />
        <text x="568" y="42" text-anchor="middle" font-size="15" font-weight="700" style="fill:var(--prin)">Bob</text>
        <text v-if="step >= 4" x="488" y="96" font-size="12" font-weight="600" style="fill:var(--warn)">④ 私密 y = {{ y }}</text>
        <text v-if="step >= 4" x="488" y="118" font-size="12" style="fill:var(--ink)">h_B = {{ grp.g }}^{{ y }} mod {{ grp.p }} = {{ hB }}</text>
        <line x1="486" y1="168" x2="650" y2="168" style="stroke:var(--line);stroke-dasharray:3 3" />
        <text v-if="step >= 4" x="488" y="192" font-size="12" style="fill:var(--ink-2)">k_B = h_A^y = {{ hA }}^{{ y }} mod {{ grp.p }}</text>
        <text v-if="step >= 4" x="568" y="216" text-anchor="middle" font-size="15" font-weight="700" style="fill:var(--ex)">k_B = {{ kB }}</text>

        <!-- 公开信道消息 1 -->
        <g :opacity="step >= 3 ? 1 : 0.16">
          <line x1="210" y1="88" x2="468" y2="88" style="stroke:var(--accent);stroke-width:2.2" marker-end="url(#l11dh-a)" />
          <text x="340" y="78" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--accent)">
            ③ 发送 (G, q={{ grp.q }}, g={{ grp.g }}, h_A={{ hA }})
          </text>
        </g>

        <!-- 公开信道消息 2 -->
        <g :opacity="step >= 4 ? 1 : 0.16">
          <line x1="468" y1="146" x2="210" y2="146" style="stroke:var(--prin);stroke-width:2.2" marker-end="url(#l11dh-b)" />
          <text x="340" y="136" text-anchor="middle" font-size="12.5" font-weight="700" style="fill:var(--prin)">
            ④ 回传 h_B = {{ hB }}
          </text>
        </g>

        <!-- 中央窃听者 Eve 视图 -->
        <rect x="226" y="168" width="228" height="62" rx="10" style="fill:var(--warn-bg);stroke:var(--warn);stroke-dasharray:4 3" />
        <text x="340" y="188" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--warn)">公开抄本 trans（Eve 全部可见）</text>
        <text x="340" y="206" text-anchor="middle" font-size="11.5" style="fill:var(--ink-2)">
          p={{ grp.p }}, q={{ grp.q }}, g={{ grp.g }}, h_A={{ step >= 3 ? hA : '?' }}, h_B={{ step >= 4 ? hB : '?' }}
        </text>
        <text x="340" y="222" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">
          Eve 不知道 x、y，也无法高效求得 g^(xy)
        </text>
      </svg>

      <div class="out prose" style="margin-top:10px">
        <b>正确性核验：</b>
        k<sub>A</sub> = h<sub>B</sub><sup>x</sup> = (g<sup>y</sup>)<sup>x</sup> = g<sup>xy mod q</sup> = {{ grp.g }}<sup>{{ xyModQ }}</sup> mod {{ grp.p }} = <b class="ok-c">{{ kA }}</b>，
        k<sub>B</sub> = h<sub>A</sub><sup>y</sup> = (g<sup>x</sup>)<sup>y</sup> = <b class="ok-c">{{ kB }}</b>，恒有 k<sub>A</sub> = k<sub>B</sub>。<br>
        <span class="muted">{{ grp.note }}</span>
      </div>
    </div>

    <!-- 模式 B：KE-eav 安全游戏 -->
    <div v-else-if="tab === 'game'">
      <p class="widget-note">
        扮演被动窃听敌手 A（群参数固定为安全素数阶子群 p = {{ GAME_GRP.p }}, q = {{ GAME_GRP.q }}, g = {{ GAME_GRP.g }}）。
        你拿到了通信抄本 trans 和一个候选群元素 k̂，判断 k̂ 究竟是「真实会话密钥 g<sup>xy</sup>（b = 0）」还是「群 G 中独立均匀随机元素 g<sup>z</sup>（b = 1）」！
      </p>

      <div class="out" style="margin-bottom:10px">
        <span class="lbl">第 {{ gameRound }} 局 · 你收到的挑战输入 (trans, k̂)</span>
        trans = (p={{ GAME_GRP.p }}, q={{ GAME_GRP.q }}, g={{ GAME_GRP.g }}, h<sub>A</sub>={{ gameHA }}, h<sub>B</sub>={{ gameHB }}) &nbsp;|&nbsp;
        <b>k̂ = {{ challengeK }}</b>
      </div>

      <div class="ctrl">
        <button class="btn primary" :disabled="guessed !== null" @click="submitGuess(0)">猜 b′ = 0（真实密钥 g^(xy)）</button>
        <button class="btn primary" :disabled="guessed !== null" @click="submitGuess(1)">猜 b′ = 1（均匀随机群元）</button>
        <button class="btn" @click="nextChallenge">下一局 →</button>
      </div>

      <div v-if="guessed !== null" class="out prose" style="margin-top:8px">
        <b :class="guessed === gameB ? 'ok-c' : 'bad-c'">
          {{ guessed === gameB ? '猜对了！实验输出 1（A 胜）' : '猜错了！实验输出 0（A 败）' }}
        </b><br>
        揭晓真相：隐藏硬币 <b>b = {{ gameB }}</b>（{{ gameB === 0 ? '真实密钥' : '独立随机群元' }}）；
        秘密指数 x = {{ gameX }}, y = {{ gameY }}，真实共享密钥 g<sup>xy</sup> mod {{ GAME_GRP.p }} = <b>{{ gameRealK }}</b>，随机对比元素 g<sup>z</sup> = <b>{{ gameRandK }}</b>。
      </div>

      <div class="stats">
        <div class="stat"><b>{{ total }}</b><span>已完成局数</span></div>
        <div class="stat"><b class="ok-c">{{ wins }}</b><span>猜对局数</span></div>
        <div class="stat"><b>{{ total ? ((wins / total) * 100).toFixed(1) + '%' : '—' }}</b><span>当前胜率（盲猜期望 50%）</span></div>
      </div>
    </div>

    <!-- 模式 C：三轮 XOR 协议反例 -->
    <div v-else>
      <p class="widget-note">
        为什么不能只用可交换的异或（XOR）模仿“双锁寄箱子”做密钥交换？调整 8 位秘密串 k、r、t，看双方如何正确合出 k，再点一键破译看窃听者 Eve 只需一步异或如何以概率 1 还原全部密钥！
      </p>

      <div class="ctrl">
        <label>秘密密钥 k = <code>{{ toBin8(xorK) }}</code><input v-model.number="xorK" type="range" min="0" max="255" @input="xorCracked = false"></label>
        <label>Alice 掩码 r = <code>{{ toBin8(xorR) }}</code><input v-model.number="xorR" type="range" min="0" max="255" @input="xorCracked = false"></label>
        <label>Bob 掩码 t = <code>{{ toBin8(xorT) }}</code><input v-model.number="xorT" type="range" min="0" max="255" @input="xorCracked = false"></label>
        <button class="btn" @click="randomizeXor">随机 k, r, t</button>
      </div>

      <div class="out" style="margin-bottom:10px">
        <span class="lbl">公开信道上的三轮消息抄本 trans = (s, u, w)</span>
        ① Alice → Bob：s = k ⊕ r = <b>{{ toBin8(xorS) }}</b><br>
        ② Bob → Alice：u = s ⊕ t = <b>{{ toBin8(xorU) }}</b><br>
        ③ Alice → Bob：w = u ⊕ r = <b>{{ toBin8(xorW) }}</b><br>
        ④ 诚实双方结果：Alice 输出 k = <b class="ok-c">{{ toBin8(xorK) }}</b>，Bob 算 w ⊕ t = <b class="ok-c">{{ toBin8(xorBobK) }}</b>（正确性成立！）
      </div>

      <div class="ctrl">
        <button class="btn primary" @click="xorCracked = true">Eve 执行一步异或破译：计算 s ⊕ u ⊕ w</button>
      </div>

      <div v-if="xorCracked" class="out prose" style="border-color:var(--warn);background:var(--warn-bg)">
        <b class="bad-c">彻底沦陷！Eve 以概率 1 恢复出完整秘密密钥：</b><br>
        <code>s ⊕ u ⊕ w = {{ toBin8(xorS) }} ⊕ {{ toBin8(xorU) }} ⊕ {{ toBin8(xorW) }} = <b>{{ toBin8(xorEveK) }}</b></code>（与真实 k = <code>{{ toBin8(xorK) }}</code> 完全一致！）<br>
        原理：<code>(k ⊕ r) ⊕ (k ⊕ r ⊕ t) ⊕ (k ⊕ t) = k</code>，所有掩码 r、t 成对抵消！这揭示了为什么安全密钥交换必须依托 DDH 这类<strong>非线性单向群结构</strong>，而不能靠线性可逆的异或运算。
      </div>
    </div>
  </Widget>
</template>
