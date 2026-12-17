// 第 10a 讲专用数论与群论计算工具（纯 TypeScript，SSR 安全）

export interface EuclidStep {
  round: number
  a: number
  b: number
  q: number
  r: number
}

export interface BacktraceStep {
  stepIndex: number
  expr: string
  // 表示 d = coefA * valA + coefB * valB
  desc: string
}

export interface ExtGcdResult {
  gcd: number
  x: number
  y: number
  steps: EuclidStep[]
  // 标准扩展欧几里得表格行（含每步回代或递推系数）
  backtrace: { text: string; highlight?: boolean }[]
}

/** 规范化非负模余数 [a mod n] ∈ {0, ..., n-1} */
export function mod(a: number, n: number): number {
  return ((a % n) + n) % n
}

/** 基础 gcd */
export function gcd(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a))
  let y = Math.abs(Math.trunc(b))
  while (y !== 0) {
    const r = x % y
    x = y
    y = r
  }
  return x
}

/** 欧几里得与扩展欧几里得完整步骤（含教材风格的反向回代过程） */
export function extendedGcdTrace(aIn: number, bIn: number): ExtGcdResult {
  const a0 = Math.max(1, Math.trunc(Math.abs(aIn)))
  const b0 = Math.max(1, Math.trunc(Math.abs(bIn)))

  const steps: EuclidStep[] = []
  let a = a0
  let b = b0
  let round = 1
  while (b !== 0) {
    const q = Math.floor(a / b)
    const r = a % b
    steps.push({ round, a, b, q, r })
    a = b
    b = r
    round++
  }
  const d = a

  // 计算精确的 (x, y) 使 a0*x + b0*y = d
  let oldR = a0, r = b0
  let oldS = 1, s = 0
  let oldT = 0, t = 1
  while (r !== 0) {
    const q = Math.floor(oldR / r)
    ;[oldR, r] = [r, oldR - q * r]
    ;[oldS, s] = [s, oldS - q * s]
    ;[oldT, t] = [t, oldT - q * t]
  }

  // 生成反向回代推导步骤（类似课件 P30-P34）
  const backtrace: { text: string; highlight?: boolean }[] = []
  // 有效带非零余数的步骤（最后一个 r=0 不参与回代）
  const nonZeroSteps = steps.filter(st => st.r !== 0)
  if (nonZeroSteps.length === 0) {
    // 说明 b0 整除 a0，d = b0 = 0 * a0 + 1 * b0
    backtrace.push({
      text: `${d} = 0 × ${a0} + 1 × ${b0}（因为 ${b0} | ${a0}，直接整除）`,
      highlight: true
    })
  } else {
    // 从最后一行 r_k = a_k - q_k * b_k 出发，其中 r_k = d
    const last = nonZeroSteps[nonZeroSteps.length - 1]
    // 当前线性组合表示为 d = c1 * u + c2 * v
    let c1 = 1
    let u = last.a
    let c2 = -last.q
    let v = last.b
    backtrace.push({
      text: `${d} = ${u} − ${last.q} × ${v}（来自第 ${last.round} 轮余数式）`
    })

    for (let i = nonZeroSteps.length - 2; i >= 0; i--) {
      const prev = nonZeroSteps[i]
      // 此时 prev.r === v，用 prev.r = prev.a - prev.q * prev.b 替换 v
      // d = c1 * u + c2 * (prev.a - prev.q * prev.b)
      // 注意 prev.b === u！所以合并同类项后：
      // d = c2 * prev.a + (c1 - c2 * prev.q) * prev.b
      const fmtTerm = (coef: number, val: number) =>
        coef === 1 ? `${val}` : coef === -1 ? `−${val}` : `${coef} × ${val}`
      const c2Sign = c2 >= 0 ? `+ ${c2}` : `− ${Math.abs(c2)}`
      const substituted = `${d} = ${fmtTerm(c1, u)} ${c2Sign} × (${prev.a} − ${prev.q} × ${prev.b})`
      const newC1 = c2
      const newU = prev.a
      const newC2 = c1 - c2 * prev.q
      const newV = prev.b
      const sign2 = newC2 >= 0 ? `+ ${newC2}` : `− ${Math.abs(newC2)}`
      const simplified = `= ${newC1} × ${newU} ${sign2} × ${newV}`
      backtrace.push({
        text: `${substituted}  ${simplified}（代入第 ${prev.round} 轮 ${prev.r} = ${prev.a} − ${prev.q}×${prev.b}）`,
        highlight: i === 0
      })
      c1 = newC1
      u = newU
      c2 = newC2
      v = newV
    }
    if (nonZeroSteps.length === 1) {
      backtrace[0].highlight = true
    }
  }

  return { gcd: d, x: oldS, y: oldT, steps, backtrace }
}

/** 模逆元（若不存在返回 null） */
export function modInverse(b: number, n: number): number | null {
  if (n <= 1) return null
  const bn = mod(b, n)
  if (bn === 0) return null
  const res = extendedGcdTrace(bn, n)
  if (res.gcd !== 1) return null
  return mod(res.x, n)
}

/** BigInt 安全快速模幂 */
export function modPowBig(base: bigint, exp: bigint, modulus: bigint): bigint {
  if (modulus === 1n) return 0n
  let result = 1n
  let b = ((base % modulus) + modulus) % modulus
  let e = exp
  while (e > 0n) {
    if ((e & 1n) === 1n) result = (result * b) % modulus
    b = (b * b) % modulus
    e >>= 1n
  }
  return result
}

export interface ModExpStep {
  index: number
  bit: '0' | '1'
  before: bigint
  afterSquare: bigint
  afterMul: bigint
  multiplied: boolean
}

/** 从高位到低位（MSB-first）平方-乘详细步骤 */
export function modExpTrace(base: bigint, exp: bigint, modulus: bigint): {
  bits: string
  result: bigint
  steps: ModExpStep[]
  mulCount: number
} {
  const m = modulus > 1n ? modulus : 2n
  const b = ((base % m) + m) % m
  if (exp === 0n) {
    return { bits: '0', result: 1n % m, steps: [], mulCount: 0 }
  }
  const bits = exp.toString(2)
  let acc = 1n
  const steps: ModExpStep[] = []
  let mulCount = 0
  for (let i = 0; i < bits.length; i++) {
    const bit = bits[i] as '0' | '1'
    const before = acc
    const afterSquare = (before * before) % m
    if (i > 0) mulCount++ // 首步 1^2 = 1 不算有效平方，但展示完整统一流程
    let afterMul = afterSquare
    let multiplied = false
    if (bit === '1') {
      afterMul = (afterSquare * b) % m
      multiplied = true
      mulCount++
    }
    steps.push({ index: i + 1, bit, before, afterSquare, afterMul, multiplied })
    acc = afterMul
  }
  return { bits, result: acc, steps, mulCount }
}

/** 质因数分解（适用于中小整数，如 ≤ 10^9） */
export function primeFactorize(n: number): { p: number; e: number }[] {
  let x = Math.trunc(Math.abs(n))
  const factors: { p: number; e: number }[] = []
  if (x <= 1) return factors
  let d = 2
  while (d * d <= x) {
    if (x % d === 0) {
      let e = 0
      while (x % d === 0) {
        x = Math.floor(x / d)
        e++
      }
      factors.push({ p: d, e })
    }
    d = d === 2 ? 3 : d + 2
  }
  if (x > 1) factors.push({ p: x, e: 1 })
  return factors
}

/** 欧拉函数 φ(n) */
export function eulerPhi(n: number): number {
  if (n <= 0) return 0
  if (n === 1) return 1
  const factors = primeFactorize(n)
  let res = 1
  for (const { p, e } of factors) {
    res *= Math.pow(p, e - 1) * (p - 1)
  }
  return res
}

/** 获取乘法群 Z_N^* 的全部元素 */
export function zStarElements(n: number): number[] {
  const res: number[] = []
  for (let i = 1; i < n; i++) {
    if (gcd(i, n) === 1) res.push(i)
  }
  return res
}

/** 精确素性判定（试除法，适用于小/中等整数） */
export function isPrimeExact(n: number): boolean {
  if (n < 2) return false
  if (n === 2 || n === 3) return true
  if (n % 2 === 0 || n % 3 === 0) return false
  for (let i = 5; i * i <= n; i += 6) {
    if (n % i === 0 || n % (i + 2) === 0) return false
  }
  return true
}

/** 计算元素 a 在 Z_N^* 中的阶（若不互素返回 null） */
export function elementOrder(a: number, n: number): number | null {
  if (n <= 1) return null
  const base = mod(a, n)
  if (gcd(base, n) !== 1) return null
  let cur = base
  let k = 1
  while (cur !== 1 && k <= n) {
    cur = (cur * base) % n
    k++
  }
  return cur === 1 ? k : null
}
