/**
 * 第 13 讲《数字签名机制》专用纯函数工具库（SSR 安全，零副作用）
 */

/** 快速模幂：计算 (base ^ exp) mod mod，支持安全整数范围内正负底数 */
export function modPow(base: number, exp: number, mod: number): number {
  if (mod <= 1) return 0
  let b = ((base % mod) + mod) % mod
  let e = exp
  let res = 1
  while (e > 0) {
    if ((e & 1) === 1) res = (res * b) % mod
    b = (b * b) % mod
    e = Math.floor(e / 2)
  }
  return res
}

/** 最大公约数 */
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

/** 扩展欧几里得求模逆：返回 a^{-1} mod m，不存在时返回 null */
export function modInv(a: number, m: number): number | null {
  let t = 0
  let newT = 1
  let r = m
  let newR = ((a % m) + m) % m
  while (newR !== 0) {
    const q = Math.floor(r / newR)
    ;[t, newT] = [newT, t - q * newT]
    ;[r, newR] = [newR, r - q * newR]
  }
  if (r !== 1) return null
  return ((t % m) + m) % m
}

/** 确定性 32 位教学用哈希（FNV-1a 变体 + 雪崩混合），仅作可视化演示 */
export function toyHash32(input: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  // 额外做一次雪崩混合，让单字符改动输出差异明显
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

/** 将字符串映射到 [0, mod - 1] */
export function hashToZq(input: string, q: number): number {
  return toyHash32(input) % q
}

/** 教学用全领域哈希：将消息映射到 Z*_N（保证与 N 互素） */
export function hashToZnStar(input: string, N: number): number {
  let salt = 0
  while (salt < 500) {
    const h = toyHash32(`${input}#${salt}`) % N
    if (h > 1 && gcd(h, N) === 1) return h
    salt++
  }
  return 2
}

/** 十六进制短摘要（8 位 hex），用于 MAC / 证书演示 */
export function shortHexHash(input: string): string {
  return toyHash32(input).toString(16).padStart(8, '0').toUpperCase()
}
