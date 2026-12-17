// 第 12 讲《公钥加密》交互组件专用工具函数（纯确定性、SSR 安全）

export function gcdBig(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a
  let y = b < 0n ? -b : b
  while (y !== 0n) {
    const t = x % y
    x = y
    y = t
  }
  return x
}

export function egcdBig(a: bigint, b: bigint): { g: bigint; x: bigint; y: bigint } {
  let oldR = a, r = b
  let oldS = 1n, s = 0n
  let oldT = 0n, t = 1n
  while (r !== 0n) {
    const q = oldR / r
    ;[oldR, r] = [r, oldR - q * r]
    ;[oldS, s] = [s, oldS - q * s]
    ;[oldT, t] = [t, oldT - q * t]
  }
  return { g: oldR, x: oldS, y: oldT }
}

export function modBig(a: bigint, m: bigint): bigint {
  return ((a % m) + m) % m
}

export function modInvBig(a: bigint, m: bigint): bigint | null {
  if (m <= 1n) return null
  const { g, x } = egcdBig(modBig(a, m), m)
  if (g !== 1n) return null
  return modBig(x, m)
}

export function modPowBig(base: bigint, exp: bigint, mod: bigint): bigint {
  if (mod === 1n) return 0n
  let res = 1n
  let b = modBig(base, mod)
  let e = exp
  while (e > 0n) {
    if (e & 1n) res = (res * b) % mod
    b = (b * b) % mod
    e >>= 1n
  }
  return res
}

export function gcdNum(a: number, b: number): number {
  let x = Math.abs(a)
  let y = Math.abs(b)
  while (y !== 0) {
    const t = x % y
    x = y
    y = t
  }
  return x
}

export function modNum(a: number, m: number): number {
  return ((a % m) + m) % m
}

export function modPowNum(base: number, exp: number, mod: number): number {
  return Number(modPowBig(BigInt(base), BigInt(exp), BigInt(mod)))
}

export function modInvNum(a: number, m: number): number | null {
  const inv = modInvBig(BigInt(a), BigInt(m))
  return inv === null ? null : Number(inv)
}

// 列出小模数 N 的乘法群 Z_N^*
export function listZnStar(N: number, limit = 64): number[] {
  const res: number[] = []
  for (let i = 1; i < N && res.length < limit; i++) {
    if (gcdNum(i, N) === 1) res.push(i)
  }
  return res
}

// 整数 e 次方根（精确 floor(n^(1/e))，用于低指数 RSA 攻击演示）
export function integerNthRoot(n: bigint, e: bigint): { root: bigint; exact: boolean } {
  if (n < 0n || e <= 0n) return { root: 0n, exact: false }
  if (n === 0n || n === 1n) return { root: n, exact: true }
  let lo = 1n
  let hi = 1n
  while (hi ** e <= n) hi <<= 1n
  while (lo + 1n < hi) {
    const mid = (lo + hi) >> 1n
    if (mid ** e <= n) lo = mid
    else hi = mid
  }
  return { root: lo, exact: lo ** e === n }
}

// 玩具随机预言机（确定性雪崩混合函数，用于 OAEP 中的 G 与 H）
export function toyOracle(input: number, outBits: number, domain: number): number {
  let h = ((input ^ (domain * 0x9e3779b9)) >>> 0) + 0x7f4a7c15
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0
  h = (h ^ (h >>> 16)) >>> 0
  // 再混一轮增强雪崩效果
  h = Math.imul(h ^ ((domain + 1) * 0x27d4eb2d), 0x165667b1) >>> 0
  h = (h ^ (h >>> 15)) >>> 0
  if (outBits >= 32) return h >>> 0
  return h & ((1 << outBits) - 1)
}

export function toBin(v: number, bits: number): string {
  return (v >>> 0).toString(2).padStart(bits, '0').slice(-bits)
}

export function toHex(v: number, digits: number): string {
  return (v >>> 0).toString(16).toUpperCase().padStart(digits, '0').slice(-digits)
}

// 确定性伪随机数（用于按钮点击刷新，不在 SSR 顶层调用 Math.random）
export function nextRandInt(maxExclusive: number, seed: number): number {
  let x = (seed ^ 0x6d2b79f5) >>> 0
  x = Math.imul(x ^ (x >>> 15), x | 1) >>> 0
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
  const r = ((x ^ (x >>> 14)) >>> 0) / 4294967296
  return Math.floor(r * maxExclusive)
}
