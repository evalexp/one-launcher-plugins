// ==============================================================================
// OneLauncher 插件: 国密 OTP (GUOMI-TOTP)
//
// 参考实现: github.com/evalexp/infosecotp/otp
//
//   secret "sn|username|randomNumber|userSeed"
//     → 派生 SM4 密钥  HMAC-SM3(key=randomNumber, data=LOCAL_KEY)[:16]
//     → 解密 userSeed  SM4-ECB(PKCS7) → "part1|part2"
//     → 计算 OTP 种子  SM3(part1 || part2) → 32 字节
//     → 生成动态口令  GUOMI-TOTP(seed, counter=ms/60000) → 6 位
//
// 本插件只实现 CLI 的 `parse --string` 能力，其余属性全部使用 Go 侧默认值：
//   - 本地密钥: 内置默认密钥（Eykt1FZjql5InmYcv2EQvq4q1pg=）
//   - 时间戳:   当前机器时间
//   - 口令位数: 6
//
// 内存擦除（有限，不构成内存安全保证）:
//   - 所有承载密钥/明文的 Uint8Array / Uint32Array（本地密钥、SM4 密钥、
//     密文、明文、OTP 种子、SM3 工作区、SM4 轮密钥等）在离开作用域前
//     统一 fill(0) 擦除，异常路径同样擦除。
//   - 解密结果按字节直接切分 part1/part2，不转成明文 JS 字符串。
//   - 不能擦除: 宿主输入框中的原始输入、宿主派发的 JS 字符串、
//     trim/split/slice 产生的字符串副本、QuickJS 字符串/原子表副本，
//     以及源码中的内置本地密钥常量。JS 字符串不可变，插件侧无法清零。
//   - 因此本插件不能保证 secret 不出现在进程内存/minidump 中；真正的
//     内存安全需要宿主以字节缓冲传递 secret 并在派发后清零输入缓冲。
// ==============================================================================

export const metadata = {
  name: "国密OTP",
  prefix: "gmotp:",
  default_config: {},
};

const DEFAULT_LOCAL_KEY_B64 = "Eykt1FZjql5InmYcv2EQvq4q1pg=";
const DIGITS = 6;
const PERIOD_MS = 60000;

let otpIcon = "key";

export function on_setup() {
  try {
    otpIcon = launcher.cache_icon("key");
  } catch (err) {
    console.warn("缓存图标失败，使用后备图标: " + err);
  }
  console.info("国密 OTP 插件已就绪");
}

export function on_query(input) {
  const raw = (input || "").trim();
  if (!raw) {
    return [
      {
        id: "gmotp_help",
        title: "国密 OTP · 输入 Secret 计算动态口令",
        subtitle: "格式: sn|username|randomNumber|userSeed（Base64）",
        icon: "info",
        badge: "国密OTP",
        payload: null,
      },
    ];
  }

  let result;
  try {
    result = forgeOTP(raw, Date.now());
  } catch (err) {
    return [
      {
        id: "gmotp_error",
        title: "国密 OTP 计算失败",
        subtitle: String(err && err.message ? err.message : err),
        icon: "error",
        badge: "国密OTP",
        payload: null,
      },
    ];
  }

  const remaining = Math.ceil((PERIOD_MS - (result.tsMs % PERIOD_MS)) / 1000);
  const who = result.username ? result.username + " · " : "";

  return [
    {
      id: "gmotp_current",
      title: result.otp,
      subtitle: `${who}当前口令 · 剩余 ${remaining}s · counter=${result.counter}（回车复制）`,
      icon: otpIcon,
      badge: "国密OTP",
      payload: { code: result.otp, kind: "current" },
    },
    {
      id: "gmotp_next",
      title: result.nextOtp,
      subtitle: `${who}下个口令 · counter=${result.counter + 1}（回车复制）`,
      icon: otpIcon,
      badge: "国密OTP",
      payload: { code: result.nextOtp, kind: "next" },
    },
  ];
}

export function on_select(item) {
  const code = item && item.payload && item.payload.code;
  if (!code) return;
  launcher.clipboard.write_text(code);
  console.info(`已复制国密 OTP [${code}] 到剪贴板`);
}

// ==============================================================================
// GUOMI-TOTP 核心流程（与 infosecotp/otp 包逐字节一致）
// ==============================================================================

function forgeOTP(secret, tsMs) {
  const parsed = parseSecret(secret);
  const localKey = base64Decode(DEFAULT_LOCAL_KEY_B64);
  let randBytes = null;
  let hmacOut = null;
  let sm4Key = null;
  let ciphertext = null;
  let plaintext = null;
  let part1 = null;
  let part2 = null;
  let seedInput = null;
  let seed = null;
  try {
    randBytes = utf8Encode(parsed.randomNum);
    hmacOut = hmacSM3(randBytes, localKey);
    sm4Key = hmacOut.slice(0, 16);
    ciphertext = base64Decode(parsed.userSeedB64);
    plaintext = sm4ECBDecrypt(ciphertext, sm4Key);

    // 按字节切分 "part1|part2"，避免把明文转成 JS 字符串
    const parts = splitSeedParts(plaintext);
    part1 = parts.part1;
    part2 = parts.part2;
    seedInput = concatBytes(part1, part2);
    seed = sm3(seedInput);

    const counter = Math.floor(tsMs / PERIOD_MS);
    return {
      username: parsed.username,
      counter,
      tsMs,
      otp: guomiTOTP(seed, counter, DIGITS),
      nextOtp: guomiTOTP(seed, counter + 1, DIGITS),
    };
  } finally {
    // 立即擦除全部二进制中间态（正常返回与异常路径都会执行）
    wipe(localKey);
    wipe(randBytes);
    wipe(hmacOut);
    wipe(sm4Key);
    wipe(ciphertext);
    wipe(plaintext);
    wipe(part1);
    wipe(part2);
    wipe(seedInput);
    wipe(seed);
  }
}

function parseSecret(secret) {
  const parts = String(secret).trim().split("|");
  if (parts.length < 4) {
    throw new Error(
      `secret 格式错误: 需要 4 段 sn|username|randomNumber|userSeed，实际 ${parts.length} 段`
    );
  }
  return {
    username: parts[1].trim(),
    randomNum: parts[2].trim(),
    userSeedB64: parts[3].trim(),
  };
}

// 在解密明文中按 '|' 切出前两段（与 Go 的 strings.Split(text, "|")[:2] 等价）。
// 返回副本，调用方负责擦除。
function splitSeedParts(plaintext) {
  let first = -1;
  for (let i = 0; i < plaintext.length; i++) {
    if (plaintext[i] === 0x7c) {
      first = i;
      break;
    }
  }
  if (first === -1) {
    throw new Error("解密结果格式错误: 缺少 '|' 分隔符");
  }
  let second = plaintext.length;
  for (let i = first + 1; i < plaintext.length; i++) {
    if (plaintext[i] === 0x7c) {
      second = i;
      break;
    }
  }
  return {
    part1: plaintext.slice(0, first),
    part2: plaintext.slice(first + 1, second),
  };
}

// ==============================================================================
// 国密 TOTP（与 Python 参考实现 guomi_totp 一致）
// ==============================================================================

function guomiTOTP(seed, counter, digits) {
  const counterBytes = new Uint8Array(8);
  let input = null;
  let h = null;
  try {
    // counter → 8 字节大端
    let c = counter;
    for (let i = 7; i >= 0; i--) {
      counterBytes[i] = c % 256;
      c = Math.floor(c / 256);
    }

    // counter hex 右补 '0' 到 32 字符
    let counterHex = bytesToHex(counterBytes);
    while (counterHex.length < 32) counterHex += "0";

    // SM3(seed || hex_decode(padded_hex))，等价于 Go 的 hex_decode(seed_hex || padded_hex)
    input = concatBytes(seed, hexToBytes(counterHex));
    h = sm3(input);

    // 32 字节 hash 分 8 组 × 4 字节大端求和
    const view = new DataView(h.buffer, h.byteOffset, h.byteLength);
    let total = 0;
    for (let i = 0; i < 8; i++) total += view.getUint32(i * 4, false);

    // mod 2^32 → mod 10^digits → 零填充
    const otp = (total % 4294967296) % Math.pow(10, digits);
    return String(otp).padStart(digits, "0");
  } finally {
    wipe(counterBytes);
    wipe(input);
    wipe(h);
  }
}

// ==============================================================================
// SM3（GB/T 32905-2016）
// ==============================================================================

function sm3(data) {
  const len = data.length;
  const padLen = len % 64 < 56 ? 56 - (len % 64) : 120 - (len % 64);
  const totalLen = len + padLen + 8;
  const padded = new Uint8Array(totalLen);
  const W = new Uint32Array(68);
  try {
    padded.set(data);
    padded[len] = 0x80;

    const bitLen = len * 8;
    const view = new DataView(padded.buffer);
    view.setUint32(totalLen - 8, Math.floor(bitLen / 4294967296), false);
    view.setUint32(totalLen - 4, bitLen % 4294967296, false);

    let h0 = 0x7380166f,
      h1 = 0x4914b2b9,
      h2 = 0x172442d7,
      h3 = 0xda8a0600;
    let h4 = 0xa96f30bc,
      h5 = 0x163138aa,
      h6 = 0xe38dee4d,
      h7 = 0xb0fb0e4e;

    for (let off = 0; off < totalLen; off += 64) {
      for (let t = 0; t < 16; t++) W[t] = view.getUint32(off + t * 4, false);
      for (let t = 16; t < 68; t++) {
        W[t] =
          (p1((W[t - 16] ^ W[t - 9] ^ rol(W[t - 3], 15)) >>> 0) ^
            rol(W[t - 13], 7) ^
            W[t - 6]) >>>
          0;
      }

      let a = h0,
        b = h1,
        c = h2,
        d = h3,
        e = h4,
        f = h5,
        g = h6,
        h = h7;

      for (let t = 0; t < 64; t++) {
        const T = t < 16 ? 0x79cc4519 : 0x7a879d8a;
        const FF = (t < 16 ? a ^ b ^ c : (a & b) | (a & c) | (b & c)) >>> 0;
        const GG = (t < 16 ? e ^ f ^ g : (e & f) | (~e & g)) >>> 0;
        const A12 = rol(a, 12);
        const SS1 = rol((A12 + e + rol(T, t % 32)) >>> 0, 7);
        const SS2 = (SS1 ^ A12) >>> 0;
        const TT1 = (FF + d + SS2 + ((W[t] ^ W[t + 4]) >>> 0)) >>> 0;
        const TT2 = (GG + h + SS1 + W[t]) >>> 0;
        d = c;
        c = rol(b, 9);
        b = a;
        a = TT1;
        h = g;
        g = rol(f, 19);
        f = e;
        e = p0(TT2);
      }

      h0 = (h0 ^ a) >>> 0;
      h1 = (h1 ^ b) >>> 0;
      h2 = (h2 ^ c) >>> 0;
      h3 = (h3 ^ d) >>> 0;
      h4 = (h4 ^ e) >>> 0;
      h5 = (h5 ^ f) >>> 0;
      h6 = (h6 ^ g) >>> 0;
      h7 = (h7 ^ h) >>> 0;
    }

    const out = new Uint8Array(32);
    const ov = new DataView(out.buffer);
    ov.setUint32(0, h0, false);
    ov.setUint32(4, h1, false);
    ov.setUint32(8, h2, false);
    ov.setUint32(12, h3, false);
    ov.setUint32(16, h4, false);
    ov.setUint32(20, h5, false);
    ov.setUint32(24, h6, false);
    ov.setUint32(28, h7, false);
    return out;
  } finally {
    wipe(padded);
    wipe(W);
  }
}

function p0(x) {
  return (x ^ rol(x, 9) ^ rol(x, 17)) >>> 0;
}

function p1(x) {
  return (x ^ rol(x, 15) ^ rol(x, 23)) >>> 0;
}

function rol(x, n) {
  n &= 31;
  return ((x << n) | (x >>> (32 - n))) >>> 0;
}

// ==============================================================================
// HMAC-SM3
// ==============================================================================

function hmacSM3(key, data) {
  const blockSize = 64;
  let keyHash = null;
  let keyPad = null;
  let k = key;
  if (k.length > blockSize) {
    keyHash = sm3(k);
    k = keyHash;
  }
  if (k.length < blockSize) {
    keyPad = new Uint8Array(blockSize);
    keyPad.set(k);
    k = keyPad;
  }

  const ipad = new Uint8Array(blockSize);
  const opad = new Uint8Array(blockSize);
  let inner = null;
  let innerHash = null;
  let outer = null;
  try {
    for (let i = 0; i < blockSize; i++) {
      ipad[i] = k[i] ^ 0x36;
      opad[i] = k[i] ^ 0x5c;
    }
    inner = concatBytes(ipad, data);
    innerHash = sm3(inner);
    outer = concatBytes(opad, innerHash);
    return sm3(outer);
  } finally {
    wipe(keyHash);
    wipe(keyPad);
    wipe(ipad);
    wipe(opad);
    wipe(inner);
    wipe(innerHash);
    wipe(outer);
  }
}

// ==============================================================================
// SM4-ECB（GB/T 32907-2016）
// ==============================================================================

const SM4_SBOX = new Uint8Array([
  0xd6, 0x90, 0xe9, 0xfe, 0xcc, 0xe1, 0x3d, 0xb7, 0x16, 0xb6, 0x14, 0xc2, 0x28,
  0xfb, 0x2c, 0x05, 0x2b, 0x67, 0x9a, 0x76, 0x2a, 0xbe, 0x04, 0xc3, 0xaa, 0x44,
  0x13, 0x26, 0x49, 0x86, 0x06, 0x99, 0x9c, 0x42, 0x50, 0xf4, 0x91, 0xef, 0x98,
  0x7a, 0x33, 0x54, 0x0b, 0x43, 0xed, 0xcf, 0xac, 0x62, 0xe4, 0xb3, 0x1c, 0xa9,
  0xc9, 0x08, 0xe8, 0x95, 0x80, 0xdf, 0x94, 0xfa, 0x75, 0x8f, 0x3f, 0xa6, 0x47,
  0x07, 0xa7, 0xfc, 0xf3, 0x73, 0x17, 0xba, 0x83, 0x59, 0x3c, 0x19, 0xe6, 0x85,
  0x4f, 0xa8, 0x68, 0x6b, 0x81, 0xb2, 0x71, 0x64, 0xda, 0x8b, 0xf8, 0xeb, 0x0f,
  0x4b, 0x70, 0x56, 0x9d, 0x35, 0x1e, 0x24, 0x0e, 0x5e, 0x63, 0x58, 0xd1, 0xa2,
  0x25, 0x22, 0x7c, 0x3b, 0x01, 0x21, 0x78, 0x87, 0xd4, 0x00, 0x46, 0x57, 0x9f,
  0xd3, 0x27, 0x52, 0x4c, 0x36, 0x02, 0xe7, 0xa0, 0xc4, 0xc8, 0x9e, 0xea, 0xbf,
  0x8a, 0xd2, 0x40, 0xc7, 0x38, 0xb5, 0xa3, 0xf7, 0xf2, 0xce, 0xf9, 0x61, 0x15,
  0xa1, 0xe0, 0xae, 0x5d, 0xa4, 0x9b, 0x34, 0x1a, 0x55, 0xad, 0x93, 0x32, 0x30,
  0xf5, 0x8c, 0xb1, 0xe3, 0x1d, 0xf6, 0xe2, 0x2e, 0x82, 0x66, 0xca, 0x60, 0xc0,
  0x29, 0x23, 0xab, 0x0d, 0x53, 0x4e, 0x6f, 0xd5, 0xdb, 0x37, 0x45, 0xde, 0xfd,
  0x8e, 0x2f, 0x03, 0xff, 0x6a, 0x72, 0x6d, 0x6c, 0x5b, 0x51, 0x8d, 0x1b, 0xaf,
  0x92, 0xbb, 0xdd, 0xbc, 0x7f, 0x11, 0xd9, 0x5c, 0x41, 0x1f, 0x10, 0x5a, 0xd8,
  0x0a, 0xc1, 0x31, 0x88, 0xa5, 0xcd, 0x7b, 0xbd, 0x2d, 0x74, 0xd0, 0x12, 0xb8,
  0xe5, 0xb4, 0xb0, 0x89, 0x69, 0x97, 0x4a, 0x0c, 0x96, 0x77, 0x7e, 0x65, 0xb9,
  0xf1, 0x09, 0xc5, 0x6e, 0xc6, 0x84, 0x18, 0xf0, 0x7d, 0xec, 0x3a, 0xdc, 0x4d,
  0x20, 0x79, 0xee, 0x5f, 0x3e, 0xd7, 0xcb, 0x39, 0x48,
]);

const SM4_FK = [0xa3b1bac6, 0x56aa3350, 0x677d9197, 0xb27022dc];

const SM4_CK = new Uint32Array([
  0x00070e15, 0x1c232a31, 0x383f464d, 0x545b6269, 0x70777e85, 0x8c939aa1,
  0xa8afb6bd, 0xc4cbd2d9, 0xe0e7eef5, 0xfc030a11, 0x181f262d, 0x343b4249,
  0x50575e65, 0x6c737a81, 0x888f969d, 0xa4abb2b9, 0xc0c7ced5, 0xdce3eaf1,
  0xf8ff060d, 0x141b2229, 0x30373e45, 0x4c535a61, 0x686f767d, 0x848b9299,
  0xa0a7aeb5, 0xbcc3cad1, 0xd8dfe6ed, 0xf4fb0209, 0x10171e25, 0x2c333a41,
  0x484f565d, 0x646b7279,
]);

function sm4ECBDecrypt(ciphertext, key) {
  if (ciphertext.length === 0 || ciphertext.length % 16 !== 0) {
    throw new Error("SM4: 密文长度不是 16 的整数倍");
  }
  const rk = sm4DecKeySchedule(key);
  const out = new Uint8Array(ciphertext.length);
  try {
    for (let i = 0; i < ciphertext.length; i += 16) {
      const block = sm4Block(ciphertext.subarray(i, i + 16), rk);
      try {
        out.set(block, i);
      } finally {
        wipe(block);
      }
    }
    // pkcs7Unpad 返回副本，因此 out 可以安全擦除
    return pkcs7Unpad(out);
  } finally {
    wipe(rk);
    wipe(out);
  }
}

function sm4EncKeySchedule(key) {
  if (key.length !== 16) throw new Error("SM4: 密钥长度必须为 16 字节");
  const kv = new DataView(key.buffer, key.byteOffset, key.byteLength);
  const K = new Uint32Array(36);
  const rk = new Uint32Array(32);
  try {
    K[0] = (kv.getUint32(0, false) ^ SM4_FK[0]) >>> 0;
    K[1] = (kv.getUint32(4, false) ^ SM4_FK[1]) >>> 0;
    K[2] = (kv.getUint32(8, false) ^ SM4_FK[2]) >>> 0;
    K[3] = (kv.getUint32(12, false) ^ SM4_FK[3]) >>> 0;
    for (let i = 0; i < 32; i++) {
      K[i + 4] =
        (K[i] ^ sm4T2((K[i + 1] ^ K[i + 2] ^ K[i + 3] ^ SM4_CK[i]) >>> 0)) >>> 0;
      rk[i] = K[i + 4];
    }
    return rk;
  } finally {
    wipe(K);
  }
}

function sm4DecKeySchedule(key) {
  const enc = sm4EncKeySchedule(key);
  const dec = new Uint32Array(32);
  try {
    for (let i = 0; i < 32; i++) dec[i] = enc[31 - i];
    return dec;
  } finally {
    wipe(enc);
  }
}

function sm4Block(block, rk) {
  const v = new DataView(block.buffer, block.byteOffset, block.byteLength);
  const X = new Uint32Array(36);
  try {
    X[0] = v.getUint32(0, false);
    X[1] = v.getUint32(4, false);
    X[2] = v.getUint32(8, false);
    X[3] = v.getUint32(12, false);
    for (let i = 0; i < 32; i++) {
      X[i + 4] =
        (X[i] ^ sm4T((X[i + 1] ^ X[i + 2] ^ X[i + 3] ^ rk[i]) >>> 0)) >>> 0;
    }
    const out = new Uint8Array(16);
    const ov = new DataView(out.buffer);
    ov.setUint32(0, X[35], false);
    ov.setUint32(4, X[34], false);
    ov.setUint32(8, X[33], false);
    ov.setUint32(12, X[32], false);
    return out;
  } finally {
    wipe(X);
  }
}

function sm4T(x) {
  const b =
    (SM4_SBOX[x & 0xff] |
      (SM4_SBOX[(x >>> 8) & 0xff] << 8) |
      (SM4_SBOX[(x >>> 16) & 0xff] << 16) |
      (SM4_SBOX[(x >>> 24) & 0xff] << 24)) >>>
    0;
  return (b ^ rol(b, 2) ^ rol(b, 10) ^ rol(b, 18) ^ rol(b, 24)) >>> 0;
}

function sm4T2(x) {
  const b =
    (SM4_SBOX[x & 0xff] |
      (SM4_SBOX[(x >>> 8) & 0xff] << 8) |
      (SM4_SBOX[(x >>> 16) & 0xff] << 16) |
      (SM4_SBOX[(x >>> 24) & 0xff] << 24)) >>>
    0;
  return (b ^ rol(b, 13) ^ rol(b, 23)) >>> 0;
}

function pkcs7Unpad(data) {
  if (data.length === 0) throw new Error("SM4: 无法去除空数据的填充");
  const n = data[data.length - 1];
  if (n === 0 || n > 16 || n > data.length) throw new Error("SM4: 无效的 PKCS7 填充");
  for (let i = data.length - n; i < data.length; i++) {
    if (data[i] !== n) throw new Error("SM4: 无效的 PKCS7 填充");
  }
  return data.slice(0, data.length - n);
}

// ==============================================================================
// 编码与内存工具
// ==============================================================================

function wipe(buf) {
  if (buf && typeof buf.fill === "function") {
    buf.fill(0);
  }
}

function concatBytes(a, b) {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

const B64_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function base64Decode(str) {
  const cleaned = String(str).replace(/[\s=]/g, "");
  if (!cleaned) return new Uint8Array(0);
  const out = [];
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < cleaned.length; i++) {
    const idx = B64_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) throw new Error("无效的 Base64 字符: " + cleaned[i]);
    buffer = (buffer << 6) | idx;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >>> bits) & 0xff);
      buffer &= (1 << bits) - 1;
    }
  }
  const bytes = new Uint8Array(out);
  // 擦除中间 JS 数组，避免明文/密钥字节残留
  for (let i = 0; i < out.length; i++) out[i] = 0;
  return bytes;
}

function utf8Encode(str) {
  const out = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c < 0x80) {
      out.push(c);
    } else if (c < 0x800) {
      out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    } else if (c >= 0xd800 && c <= 0xdbff) {
      const lo = str.charCodeAt(++i);
      c = 0x10000 + ((c - 0xd800) << 10) + (lo - 0xdc00);
      out.push(
        0xf0 | (c >> 18),
        0x80 | ((c >> 12) & 0x3f),
        0x80 | ((c >> 6) & 0x3f),
        0x80 | (c & 0x3f)
      );
    } else {
      out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
  }
  const bytes = new Uint8Array(out);
  // 擦除中间 JS 数组
  for (let i = 0; i < out.length; i++) out[i] = 0;
  return bytes;
}

function bytesToHex(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i++) {
    s += (bytes[i] < 16 ? "0" : "") + bytes[i].toString(16);
  }
  return s;
}

function hexToBytes(hex) {
  if (hex.length % 2 !== 0) throw new Error("无效的 hex 字符串");
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}
