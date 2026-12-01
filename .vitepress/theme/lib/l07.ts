// 第 07 讲（消息认证）交互组件共用的教学工具函数
// 注意：以下玩具 PRF / MAC / 加密仅用于课堂演示，不具备任何真实密码学安全性。

export function mix32(h: number): number {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}

// 字符串快速哈希为 32 位无符号整数（FNV-1a 变体 + mix32）
export function hashStr(s: string, seed = 0x811c9dc5): number {
  let h = seed >>> 0
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i) & 0xff
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return mix32(h)
}

// 玩具定长 PRF：输入 32 位密钥 k 与整数 x，输出 nBits 位（默认 16 位）
export function toyPrfInt(k: number, x: number, nBits = 16): number {
  const h = mix32(mix32((k >>> 0) ^ 0x9e3779b9) ^ Math.imul((x >>> 0) + 1, 0x27d4eb2d))
  return nBits >= 32 ? h : h & ((1 << nBits) - 1)
}

// 玩具字符串 PRF：F_k(s)，输出 nBits 位（默认 16 位）
export function toyPrfStr(k: number, s: string, nBits = 16): number {
  const h = mix32(hashStr(s, (k >>> 0) ^ 0x517cc1b7) ^ mix32(k >>> 0))
  return nBits >= 32 ? h : h & ((1 << nBits) - 1)
}

// 格式化为定宽十六进制
export function hex(v: number, bits = 16): string {
  const digits = Math.ceil(bits / 4)
  return (v >>> 0).toString(16).toUpperCase().padStart(digits, '0').slice(-digits)
}

// 格式化为定宽二进制
export function bin(v: number, bits = 8): string {
  return (v >>> 0).toString(2).padStart(bits, '0').slice(-bits)
}

// 解析定长十六进制（最多 4 位）
export function parseHex(s: string, maxBits = 16): number | null {
  const t = s.trim().toLowerCase().replace(/^0x/, '')
  const maxChars = Math.ceil(maxBits / 4)
  if (!t || t.length > maxChars || !/^[0-9a-f]+$/.test(t)) return null
  const v = parseInt(t, 16)
  return v & ((1 << maxBits) - 1)
}

// 字符串转为字节数组（仅取低 8 位）
export function strToBytes(s: string): number[] {
  return Array.from(s, ch => ch.charCodeAt(0) & 0xff)
}

// 字节数组转为可打印 ASCII（不可打印字节显示为 ·）
export function bytesToAscii(bytes: number[]): string {
  return bytes.map(b => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '·')).join('')
}

// Basic CBC-MAC（16 位块演示版）：t_0 = iv (默认 0)，t_i = F_k(t_{i-1} ⊕ m_i)
export function basicCbcMacTrace(k: number, blocks: number[], iv = 0): { xorIn: number[]; out: number[]; tag: number } {
  const xorIn: number[] = []
  const out: number[] = []
  let prev = iv & 0xffff
  for (const m of blocks) {
    const x = (prev ^ (m & 0xffff)) & 0xffff
    const y = toyPrfInt(k, x, 16)
    xorIn.push(x)
    out.push(y)
    prev = y
  }
  return { xorIn, out, tag: prev }
}

// 变长安全变体 1：前缀长度 |m|（以块数编码为 16 位块）
export function lengthPrependedCbcMac(k: number, blocks: number[]): { fullBlocks: number[]; xorIn: number[]; out: number[]; tag: number } {
  const fullBlocks = [blocks.length & 0xffff, ...blocks]
  const tr = basicCbcMacTrace(k, fullBlocks, 0)
  return { fullBlocks, ...tr }
}

// 变长安全变体 2：两密钥 CBC-MAC，末尾再用 k2 加密
export function twoKeyCbcMac(k1: number, k2: number, blocks: number[]): { innerTag: number; tag: number; trace: ReturnType<typeof basicCbcMacTrace> } {
  const trace = basicCbcMacTrace(k1, blocks, 0)
  const tag = toyPrfInt(k2, trace.tag, 16)
  return { innerTag: trace.tag, tag, trace }
}

// 4 字符一块转为 16 位（取前 2 字节 ASCII，方便显示）
export function textTo16BitBlocks(s: string): number[] {
  const padded = s.length % 2 === 0 ? s : s + ' '
  const res: number[] = []
  for (let i = 0; i < padded.length; i += 2) {
    res.push(((padded.charCodeAt(i) & 0xff) << 8) | (padded.charCodeAt(i + 1) & 0xff))
  }
  return res.length ? res : [0x2020]
}

export function block16ToText(b: number): string {
  const c1 = (b >>> 8) & 0xff
  const c2 = b & 0xff
  const f = (c: number) => (c >= 32 && c <= 126 ? String.fromCharCode(c) : '·')
  return f(c1) + f(c2)
}

export function randInt(bits: number): number {
  return Math.floor(Math.random() * (2 ** bits))
}
