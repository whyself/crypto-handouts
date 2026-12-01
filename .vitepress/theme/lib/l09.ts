// 第 09 讲《单向函数与硬核谓词》交互组件共享纯函数库（SSR 安全）

export type Bit = 0 | 1

export function numToBits(v: number, len: number): Bit[] {
  const out: Bit[] = []
  for (let i = len - 1; i >= 0; i--) out.push(((v >> i) & 1) as Bit)
  return out
}

export function bitsToNum(bits: Bit[]): number {
  let v = 0
  for (const b of bits) v = (v << 1) | b
  return v
}

export function bitsToStr(bits: Bit[]): string {
  return bits.join('')
}

export function randBits(len: number): Bit[] {
  return Array.from({ length: len }, () => (Math.random() < 0.5 ? 0 : 1) as Bit)
}

export function dotMod2(x: Bit[], r: Bit[]): Bit {
  let acc = 0
  const n = Math.min(x.length, r.length)
  for (let i = 0; i < n; i++) acc ^= x[i] & r[i]
  return (acc & 1) as Bit
}

// 模幂运算（安全处理 JS 53-bit 内整数，采用 BigInt 避免中间溢出）
export function modPow(base: number, exp: number, mod: number): number {
  let b = BigInt(base) % BigInt(mod)
  let e = BigInt(exp)
  const m = BigInt(mod)
  let res = 1n
  while (e > 0n) {
    if (e & 1n) res = (res * b) % m
    b = (b * b) % m
    e >>= 1n
  }
  return Number(res)
}

export function modPowSteps(base: number, exp: number, mod: number): { result: number; mulSteps: number; bits: string } {
  const bits = exp.toString(2)
  let res = 1n
  let b = BigInt(base) % BigInt(mod)
  const m = BigInt(mod)
  let e = BigInt(exp)
  let mulSteps = 0
  while (e > 0n) {
    if (e & 1n) {
      res = (res * b) % m
      mulSteps++
    }
    e >>= 1n
    if (e > 0n) {
      b = (b * b) % m
      mulSteps++
    }
  }
  return { result: Number(res), mulSteps: Math.max(1, mulSteps), bits }
}

// 8-bit 教学用玩具单向置换：利用 3 是素数 257 的原根
// x ∈ [0, 255] -> (3^(x+1) mod 257) - 1 ∈ [0, 255]，严格双射
export function toyOwp8(bits: Bit[]): Bit[] {
  const x = bitsToNum(bits)
  const y = modPow(3, x + 1, 257) - 1
  return numToBits(y, 8)
}

// 4-bit 教学用玩具单向置换：利用 3 是素数 17 的原根
// x ∈ [0, 15] -> (3^(x+1) mod 17) - 1 ∈ [0, 15]，严格双射
export function toyOwp4(bits: Bit[]): Bit[] {
  const x = bitsToNum(bits)
  const y = modPow(3, x + 1, 17) - 1
  return numToBits(y, 4)
}

export function isPrime(n: number): boolean {
  if (n < 2) return false
  if (n % 2 === 0) return n === 2
  if (n % 3 === 0) return n === 3
  for (let d = 5; d * d <= n; d += 6) {
    if (n % d === 0 || n % (d + 2) === 0) return false
  }
  return true
}

export function randomPrimeBits(bits: number): number {
  const lo = 1 << (bits - 1)
  const hi = (1 << bits) - 1
  for (let attempt = 0; attempt < 2000; attempt++) {
    const cand = (lo + Math.floor(Math.random() * (hi - lo + 1))) | 1
    if (cand <= hi && isPrime(cand)) return cand
  }
  // 确定性兜底
  for (let c = lo | 1; c <= hi; c += 2) {
    if (isPrime(c)) return c
  }
  return 17
}

export function trialFactor(n: number): { p: number; q: number; steps: number } {
  if (n % 2 === 0) return { p: 2, q: n / 2, steps: 1 }
  let steps = 1
  const lim = Math.floor(Math.sqrt(n))
  for (let d = 3; d <= lim; d += 2) {
    steps++
    if (n % d === 0) return { p: d, q: n / d, steps }
  }
  return { p: 1, q: n, steps }
}

export function discreteLogBrute(g: number, p: number, target: number): { x: number; steps: number } {
  let cur = 1
  for (let x = 1; x < p; x++) {
    cur = (cur * g) % p
    if (cur === target) return { x, steps: x }
  }
  return { x: -1, steps: p - 1 }
}

export function subsetSumBrute(nums: number[], target: number): { mask: number; steps: number } {
  const n = nums.length
  const total = 1 << n
  for (let mask = 0; mask < total; mask++) {
    let s = 0
    for (let i = 0; i < n; i++) {
      if ((mask >> i) & 1) s += nums[i]
    }
    if (s === target) return { mask, steps: mask + 1 }
  }
  return { mask: -1, steps: total }
}
