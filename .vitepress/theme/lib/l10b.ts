// 第 10b 讲专用数论与群论计算工具（纯函数，SSR 安全）

export function mod(a: number, m: number): number {
  return ((a % m) + m) % m
}

export function gcd(a: number, b: number): number {
  let x = Math.abs(a)
  let y = Math.abs(b)
  while (y !== 0) {
    const t = x % y
    x = y
    y = t
  }
  return x
}

export interface ExtGcdStep {
  a: number
  b: number
  q: number
  r: number
}

export function extGcd(a: number, b: number): {
  g: number
  x: number
  y: number
  steps: ExtGcdStep[]
} {
  const steps: ExtGcdStep[] = []
  let oldR = a, r = b
  let oldS = 1, s = 0
  let oldT = 0, t = 1
  while (r !== 0) {
    const q = Math.floor(oldR / r)
    const nextR = oldR - q * r
    steps.push({ a: oldR, b: r, q, r: nextR })
    oldR = r
    r = nextR
    const nextS = oldS - q * s
    oldS = s
    s = nextS
    const nextT = oldT - q * t
    oldT = t
    t = nextT
  }
  return { g: oldR, x: oldS, y: oldT, steps }
}

export function modInv(a: number, m: number): number | null {
  const { g, x } = extGcd(mod(a, m), m)
  if (g !== 1) return null
  return mod(x, m)
}

export function modPow(base: number, exp: number, m: number): number {
  if (m === 1) return 0
  let b = BigInt(mod(base, m))
  let e = BigInt(exp)
  const modB = BigInt(m)
  let res = 1n
  while (e > 0n) {
    if ((e & 1n) === 1n) res = (res * b) % modB
    b = (b * b) % modB
    e >>= 1n
  }
  return Number(res)
}

export function znStar(n: number): number[] {
  const res: number[] = []
  for (let i = 1; i < n; i++) {
    if (gcd(i, n) === 1) res.push(i)
  }
  return res
}

export function eulerPhi(n: number): number {
  return znStar(n).length
}

export interface CrtTwoResult {
  N: number
  X: number
  Y: number
  oneP: number
  oneQ: number
  x: number
}

/** 两因子 CRT 逆映射：N = p * q，已知 (xp, xq) 求 x in Z_N */
export function crtTwo(p: number, q: number, xp: number, xq: number): CrtTwoResult | null {
  const { g, x: X, y: Y } = extGcd(p, q)
  if (g !== 1) return null
  const N = p * q
  // Xp + Yq = 1 => Xp = 0 (mod p), Xp = 1 (mod q) => 1_q = [Xp mod N]
  // Yq = 1 (mod p), Yq = 0 (mod q) => 1_p = [Yq mod N]
  const oneP = mod(Y * q, N)
  const oneQ = mod(X * p, N)
  const x = mod(xp * oneP + xq * oneQ, N)
  return { N, X, Y, oneP, oneQ, x }
}

export interface CrtMultiResult {
  N: number
  bases: { mi: number; Mi: number; inv: number; ei: number }[]
  rawSum: number
  x: number
}

/** 多因子 CRT 逆映射：moduli 两两互素 */
export function crtMulti(remainders: number[], moduli: number[]): CrtMultiResult | null {
  const k = moduli.length
  if (k !== remainders.length || k === 0) return null
  for (let i = 0; i < k; i++) {
    for (let j = i + 1; j < k; j++) {
      if (gcd(moduli[i], moduli[j]) !== 1) return null
    }
  }
  const N = moduli.reduce((acc, v) => acc * v, 1)
  const bases = moduli.map((mi) => {
    const Mi = N / mi
    const inv = modInv(Mi, mi) ?? 0
    const ei = mod(Mi * inv, N)
    return { mi, Mi, inv, ei }
  })
  const rawSum = remainders.reduce((acc, r, i) => acc + mod(r, moduli[i]) * bases[i].ei, 0)
  return { N, bases, rawSum, x: mod(rawSum, N) }
}

export interface ElementOrderInfo {
  el: number
  order: number
  subgroup: number[]
  isGenerator: boolean
}

export function analyzeAdditiveGroup(m: number): {
  elements: number[]
  order: number
  rows: ElementOrderInfo[]
  generators: number[]
  isCyclic: boolean
} {
  const elements = Array.from({ length: m }, (_, i) => i)
  const rows: ElementOrderInfo[] = elements.map((el) => {
    const subgroup: number[] = [0]
    let cur = mod(el, m)
    while (cur !== 0) {
      subgroup.push(cur)
      cur = mod(cur + el, m)
    }
    const ord = subgroup.length
    return { el, order: ord, subgroup, isGenerator: ord === m }
  })
  const generators = rows.filter((r) => r.isGenerator).map((r) => r.el)
  return { elements, order: m, rows, generators, isCyclic: generators.length > 0 }
}

export function analyzeMultiplicativeGroup(n: number): {
  elements: number[]
  order: number
  rows: ElementOrderInfo[]
  generators: number[]
  isCyclic: boolean
} {
  const elements = znStar(n)
  const m = elements.length
  const rows: ElementOrderInfo[] = elements.map((el) => {
    const subgroup: number[] = [1]
    let cur = mod(el, n)
    while (cur !== 1) {
      subgroup.push(cur)
      cur = mod(cur * el, n)
    }
    const ord = subgroup.length
    return { el, order: ord, subgroup, isGenerator: ord === m }
  })
  const generators = rows.filter((r) => r.isGenerator).map((r) => r.el)
  return { elements, order: m, rows, generators, isCyclic: generators.length > 0 }
}

/** 勒让德符号 (a/p)，p 为奇素数，返回 1（二次剩余）或 -1（非剩余）或 0 */
export function legendreSymbol(a: number, p: number): number {
  const v = mod(a, p)
  if (v === 0) return 0
  const r = modPow(v, (p - 1) / 2, p)
  return r === 1 ? 1 : -1
}

/** 小群离散对数：在模 p 下求 x in [0, order-1] 使 g^x = h (mod p) */
export function discreteLogSmall(g: number, h: number, p: number, order: number): number | null {
  let cur = 1
  const target = mod(h, p)
  for (let x = 0; x < order; x++) {
    if (cur === target) return x
    cur = (cur * g) % p
  }
  return null
}
