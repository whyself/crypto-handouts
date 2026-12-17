// 第 11 讲《密钥管理与公钥加密变革》专用数论与演示工具（SSR 安全、纯函数）

export interface DhGroup {
  id: string
  label: string
  p: number       // 素数模数
  q: number       // 循环子群的阶（素数阶子群可抵抗 Pohlig-Hellman 与勒让德符号泄露）
  g: number       // 阶为 q 的生成元
  isPrimeOrder: boolean
  note: string
}

/** 教学用循环群预设（安全素数 p = 2q + 1 的二次剩余子群 G_q ⊂ Z_p*） */
export const DH_GROUPS: DhGroup[] = [
  {
    id: 'p23-q11',
    label: 'G ⊂ Z₂₃*（p = 23, q = 11, g = 4，素数阶子群）',
    p: 23,
    q: 11,
    g: 4,
    isPrimeOrder: true,
    note: '23 = 2×11 + 1 为安全素数，g = 4 = 2² mod 23 生成阶为素数 q = 11 的二次剩余子群，DDH 在该子群上无勒让德符号泄露。'
  },
  {
    id: 'p47-q23',
    label: 'G ⊂ Z₄₇*（p = 47, q = 23, g = 4，素数阶子群）',
    p: 47,
    q: 23,
    g: 4,
    isPrimeOrder: true,
    note: '47 = 2×23 + 1 为安全素数，g = 4 生成阶为 23 的素数阶子群，数值大小适中、便于手算与心算验证。'
  },
  {
    id: 'p107-q53',
    label: 'G ⊂ Z₁₀₇*（p = 107, q = 53, g = 4，素数阶子群）',
    p: 107,
    q: 53,
    g: 4,
    isPrimeOrder: true,
    note: '107 = 2×53 + 1 为安全素数，群规模更大，适合体验 DDH 挑战游戏中的随机感。'
  },
  {
    id: 'p23-q22',
    label: 'Z₂₃* 完整乘法群（p = 23, q = 22, g = 5，合数阶对照）',
    p: 23,
    q: 22,
    g: 5,
    isPrimeOrder: false,
    note: '完整群 Z₂₃* 的阶 q = 22 是偶数，通过判断是否为二次剩余可获知指数奇偶性，故严格来说 DDH 在 Z_p* 上不成立（教学常仅作入门演示）。'
  }
]

/** 使用 BigInt 精确计算 base^exp mod mod（避免 JS Number 精度溢出） */
export function modPow(base: number, exp: number, mod: number): number {
  if (mod <= 1) return 0
  let b = BigInt(((base % mod) + mod) % mod)
  let e = BigInt(Math.max(0, Math.floor(exp)))
  const m = BigInt(mod)
  let res = 1n
  while (e > 0n) {
    if (e & 1n) res = (res * b) % m
    b = (b * b) % m
    e >>= 1n
  }
  return Number(res)
}

/** 列出由 g 生成的所有群元素（按指数 0..q-1 排列） */
export function groupElements(g: number, q: number, p: number): number[] {
  const arr: number[] = []
  let cur = 1
  for (let i = 0; i < q; i++) {
    arr.push(cur)
    cur = (cur * g) % p
  }
  return arr
}

/** 将会话密钥整数映射为简短演示用十六进制密文（教学可视化用 XOR 流） */
export function toyEncryptHex(plain: string, keyNum: number): string {
  const bytes: string[] = []
  let state = (keyNum * 2654435761 + 17) >>> 0
  for (let i = 0; i < plain.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    const mask = (state >>> 16) & 0xff
    const code = plain.charCodeAt(i) & 0xff
    bytes.push((code ^ mask).toString(16).padStart(2, '0').toUpperCase())
  }
  return bytes.join(' ')
}

/** 确定性伪随机整数（用于组件内部可复现演示，不依赖浏览器特定 API） */
export function pickInRange(min: number, max: number, seed: number): number {
  const span = Math.max(1, max - min + 1)
  const x = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0
  return min + (x % span)
}
