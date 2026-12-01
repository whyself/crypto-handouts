// 第 08 讲《哈希函数及其应用》专用教学工具库（纯同步、SSR 安全）

export function strToBytes(s: string): number[] {
  const out: number[] = []
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i)
    if (code < 0x80) {
      out.push(code)
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f))
    } else {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f))
    }
  }
  return out
}

export function toHex(val: number, bits = 16): string {
  const digits = Math.ceil(bits / 4)
  const mask = bits >= 32 ? 0xffffffff : (1 << bits) - 1
  return ((val >>> 0) & mask).toString(16).toUpperCase().padStart(digits, '0')
}

export function toBin(val: number, bits = 8): string {
  const mask = bits >= 32 ? 0xffffffff : (1 << bits) - 1
  return ((val >>> 0) & mask).toString(2).padStart(bits, '0')
}

export function bytesToHex(bytes: number[]): string {
  return bytes.map(b => (b & 0xff).toString(16).toUpperCase().padStart(2, '0')).join(' ')
}

export function bytesToPreview(bytes: number[]): string {
  return bytes
    .map(b => (b >= 32 && b <= 126 ? String.fromCharCode(b) : `\\x${(b & 0xff).toString(16).padStart(2, '0')}`))
    .join('')
}

// 良好雪崩性质的 32 位教学混合函数（SplitMix32 + Murmur3 finalizer）
function mix32(x: number): number {
  let h = (x >>> 0) + 0x9e3779b9
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0
  return (h ^ (h >>> 16)) >>> 0
}

/**
 * 教学用压缩函数 h^s(z || x)：
 * 将前序链状态 z（a 位）与当前消息块 x（任意字节数组，b 位）和公开键 s 混合，输出 a 位新状态。
 */
export function toyCompress(z: number, block: number[], bits = 16, seed = 0x51a7): number {
  let acc = mix32((z >>> 0) ^ Math.imul((seed >>> 0) ^ 0x243f6a88, 0x27d4eb2d))
  for (let i = 0; i < block.length; i++) {
    acc = mix32(acc ^ (((block[i] & 0xff) + i * 131) >>> 0))
  }
  acc = mix32(acc ^ (block.length * 0x9e3779b1))
  const mask = bits >= 32 ? 0xffffffff : (1 << bits) - 1
  return (acc & mask) >>> 0
}

/**
 * Merkle–Damgård 分块与填充（对应课件 P15）：
 * 1. 用 0 字节补齐到 blockBytes 的整数倍（空消息记 B=0）
 * 2. 追加一个长度块 x_{B+1}，记录原始比特长度 L = bytes.length * 8（大端编码）
 */
export interface MdPadResult {
  origBitLen: number
  dataBlocks: number[][]
  lengthBlock: number[]
  allBlocks: number[][]
  padBytesCount: number
}

export function mdPad(bytes: number[], blockBytes = 4, withLengthBlock = true): MdPadResult {
  const origBitLen = bytes.length * 8
  const padded = bytes.slice()
  const rem = padded.length % blockBytes
  const padBytesCount = padded.length === 0 ? 0 : (rem === 0 ? 0 : blockBytes - rem)
  for (let i = 0; i < padBytesCount; i++) padded.push(0x00)

  const dataBlocks: number[][] = []
  for (let i = 0; i < padded.length; i += blockBytes) {
    dataBlocks.push(padded.slice(i, i + blockBytes))
  }

  // 长度块：大端存储 origBitLen（最多 32 位教学演示）
  const lengthBlock = new Array(blockBytes).fill(0)
  let lenVal = origBitLen >>> 0
  for (let i = blockBytes - 1; i >= 0; i--) {
    lengthBlock[i] = lenVal & 0xff
    lenVal >>>= 8
  }

  const allBlocks = withLengthBlock ? [...dataBlocks, lengthBlock] : (dataBlocks.length ? dataBlocks : [new Array(blockBytes).fill(0)])
  return { origBitLen, dataBlocks, lengthBlock, allBlocks, padBytesCount }
}

export interface MdTrace {
  iv: number
  pad: MdPadResult
  states: number[] // z_0, z_1, ..., z_{B+1}
  digest: number
}

/**
 * 执行完整 Merkle–Damgård 链式压缩，返回每步状态以便可视化与回溯。
 */
export function mdHash(
  bytes: number[],
  bits = 16,
  seed = 0x51a7,
  blockBytes = 4,
  withLengthBlock = true,
  iv = 0
): MdTrace {
  const mask = bits >= 32 ? 0xffffffff : (1 << bits) - 1
  const z0 = (iv >>> 0) & mask
  const pad = mdPad(bytes, blockBytes, withLengthBlock)
  const states: number[] = [z0]
  let z = z0
  for (const blk of pad.allBlocks) {
    z = toyCompress(z, blk, bits, seed)
    states.push(z)
  }
  return { iv: z0, pad, states, digest: z }
}

export function toyHashStr(text: string, bits = 16, seed = 0x51a7): number {
  return mdHash(strToBytes(text), bits, seed, 4, true, 0).digest
}

/**
 * 演示针对 H(k || m) 的真实长度扩展攻击（MD 结构）：
 * 已知 tag = H(k || m)，且知道 |k| 与 m，但完全不知道 k 的值。
 * 敌手构造 m* = m || pad(k || m) || ext，从状态 z = tag 继续压缩 ext 及其新的最终长度块，
 * 伪造出的 tag* 将严格等于 H(k || m*)！
 */
export interface LengthExtResult {
  prefixPaddedBytes: number[]   // m || pad(k||m)（不含 k，供发送给服务器）
  forgedMsgBytes: number[]      // m* = m || pad(k||m) || ext
  extBlocks: number[][]         // 敌手继续喂给压缩函数的后缀块（含新总长度块）
  forgedTag: number             // 敌手无密钥算出的标签
  realTag: number               // 服务器用真密钥 k 算出的 H(k || m*)
  success: boolean
}

export function runLengthExtension(
  keyBytes: number[],
  msgBytes: number[],
  extBytes: number[],
  bits = 16,
  seed = 0x51a7,
  blockBytes = 4
): LengthExtResult {
  // 1. 服务器对原消息计算 tag = H(k || m)
  const origFull = [...keyBytes, ...msgBytes]
  const origTrace = mdHash(origFull, bits, seed, blockBytes, true, 0)
  const tag = origTrace.digest

  // 2. 敌手仅根据 keyBytes.length、msgBytes、tag 和 extBytes 构造伪造
  // 原填充后总字节数 = origTrace.pad.allBlocks.length * blockBytes
  const origPaddedBlocksBytes = origTrace.pad.allBlocks.flat()
  // 去掉开头的 k，剩下的就是 m || 0-padding || len(k||m)
  const prefixWithoutKey = origPaddedBlocksBytes.slice(keyBytes.length)
  const forgedMsgBytes = [...prefixWithoutKey, ...extBytes]

  // 新总长度（含 k）的比特数
  const totalOrigBitLen = (keyBytes.length + forgedMsgBytes.length) * 8
  // 对 extBytes 单独补 0 至 blockBytes 的倍数，并追加新总长度块
  const extPadded = extBytes.slice()
  const rem = extPadded.length % blockBytes
  if (extPadded.length > 0 && rem !== 0) {
    for (let i = 0; i < blockBytes - rem; i++) extPadded.push(0x00)
  }
  const extDataBlocks: number[][] = []
  for (let i = 0; i < extPadded.length; i += blockBytes) {
    extDataBlocks.push(extPadded.slice(i, i + blockBytes))
  }
  const newLenBlock = new Array(blockBytes).fill(0)
  let lv = totalOrigBitLen >>> 0
  for (let i = blockBytes - 1; i >= 0; i--) {
    newLenBlock[i] = lv & 0xff
    lv >>>= 8
  }
  const extBlocks = [...extDataBlocks, newLenBlock]

  // 敌手直接以 tag 为链状态继续压缩（无需 k！）
  let forgedTag = tag
  for (const blk of extBlocks) {
    forgedTag = toyCompress(forgedTag, blk, bits, seed)
  }

  // 3. 服务器端验证：用真正的 k 计算 H(k || forgedMsgBytes)
  const realTag = mdHash([...keyBytes, ...forgedMsgBytes], bits, seed, blockBytes, true, 0).digest

  return {
    prefixPaddedBytes: prefixWithoutKey,
    forgedMsgBytes,
    extBlocks,
    forgedTag,
    realTag,
    success: forgedTag === realTag
  }
}

/**
 * 教学用 HMAC：H((k ⊕ opad) || H((k ⊕ ipad) || m))
 */
export interface HmacTrace {
  kPad: number[]
  kIpad: number[]
  kOpad: number[]
  innerHash: number
  outerHash: number
}

export function toyHmac(key: string, msg: string, bits = 16, seed = 0x51a7, blockBytes = 4): HmacTrace {
  const rawK = strToBytes(key)
  const kPad = new Array(blockBytes).fill(0)
  for (let i = 0; i < Math.min(rawK.length, blockBytes); i++) kPad[i] = rawK[i]
  const kIpad = kPad.map(b => b ^ 0x36)
  const kOpad = kPad.map(b => b ^ 0x5c)
  const innerHash = mdHash([...kIpad, ...strToBytes(msg)], bits, seed, blockBytes, true, 0).digest
  const innerBytes = [(innerHash >> 8) & 0xff, innerHash & 0xff]
  const outerHash = mdHash([...kOpad, ...innerBytes], bits, seed, blockBytes, true, 0).digest
  return { kPad, kIpad, kOpad, innerHash, outerHash }
}

/**
 * Merkle Tree（8 叶子完全二叉树，对应课件 P34 图 7）
 */
export interface MerkleNode {
  id: string
  label: string
  hash: number
  level: number // 0=root, 1, 2, 3=leaf
  index: number
}

export function buildMerkleTree(leaves: string[], bits = 16, seed = 0x51a7) {
  const hLeaves = leaves.map(s => toyHashStr(s, bits, seed))
  const lvl2: number[] = []
  for (let i = 0; i < 4; i++) {
    lvl2.push(toyHashStr(`${toHex(hLeaves[2 * i], bits)}|${toHex(hLeaves[2 * i + 1], bits)}`, bits, seed))
  }
  const lvl1: number[] = [
    toyHashStr(`${toHex(lvl2[0], bits)}|${toHex(lvl2[1], bits)}`, bits, seed),
    toyHashStr(`${toHex(lvl2[2], bits)}|${toHex(lvl2[3], bits)}`, bits, seed)
  ]
  const root = toyHashStr(`${toHex(lvl1[0], bits)}|${toHex(lvl1[1], bits)}`, bits, seed)
  return { leaves: hLeaves, lvl2, lvl1, root }
}

/**
 * 生日碰撞概率计算（支持小 N 精确乘积与大 N 指数近似）
 */
export function birthdayExact(N: number, q: number): number {
  if (q <= 1) return 0
  if (q > N) return 1
  if (N <= 1e6 && q <= 10000) {
    let noColl = 1
    for (let i = 1; i < q; i++) {
      noColl *= (N - i) / N
    }
    return 1 - noColl
  }
  // 大 N 时使用高精度 1 - exp(-q(q-1)/(2N))
  const x = (q * (q - 1)) / (2 * N)
  return -Math.expm1(-x)
}

export function birthdayUpperBound(N: number, q: number): number {
  if (q <= 1) return 0
  return Math.min(1, (q * (q - 1)) / (2 * N))
}

export function birthdayLowerBound(N: number, q: number): number {
  if (q <= 1) return 0
  // 恒成立的紧指数下界：因 1 - x <= e^{-x} 对所有 x >= 0 成立，故 Pr[coll] >= 1 - exp(-q(q-1)/(2N)) 恒 <= 精确值
  // 当 q <= sqrt(2N) 时，教材线性下界 q(q-1)/(4N) 同样成立且 <= 1 - exp(-q(q-1)/(2N))
  if (q <= Math.sqrt(2 * N)) {
    return (q * (q - 1)) / (4 * N)
  }
  const x = (q * (q - 1)) / (2 * N)
  return -Math.expm1(-x)
}
