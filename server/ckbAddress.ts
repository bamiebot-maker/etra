import crypto from 'node:crypto';

const CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const BECH32M_CONST = 0x2bc830a3;

function polymod(values: number[]): number {
  const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const top = chk >> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) {
      if ((top >> i) & 1) chk ^= GEN[i];
    }
  }
  return chk;
}

function hrpExpand(hrp: string): number[] {
  const ret: number[] = [];
  for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) >> 5);
  ret.push(0);
  for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) & 31);
  return ret;
}

function createChecksum(hrp: string, data: number[]): number[] {
  const values = hrpExpand(hrp).concat(data).concat([0, 0, 0, 0, 0, 0]);
  const mod = polymod(values) ^ BECH32M_CONST;
  const ret: number[] = [];
  for (let p = 0; p < 6; p++) {
    ret.push((mod >> (5 * (5 - p))) & 31);
  }
  return ret;
}

function convertBits(data: Buffer, fromBits: number, toBits: number, pad: boolean): number[] {
  let acc = 0;
  let bits = 0;
  const ret: number[] = [];
  const maxv = (1 << toBits) - 1;
  for (const value of data) {
    acc = (acc << fromBits) | value;
    bits += fromBits;
    while (bits >= toBits) {
      bits -= toBits;
      ret.push((acc >> bits) & maxv);
    }
  }
  if (pad && bits > 0) {
    ret.push((acc << (toBits - bits)) & maxv);
  }
  return ret;
}

export function verifyBech32mCkbAddress(addr: string): boolean {
  const lower = addr.toLowerCase();
  const sep = lower.lastIndexOf('1');
  if (sep < 1 || sep + 7 > lower.length) return false;
  const hrp = lower.slice(0, sep);
  if (hrp !== 'ckt' && hrp !== 'ckb') return false;
  const data: number[] = [];
  for (let i = sep + 1; i < lower.length; i++) {
    const idx = CHARSET.indexOf(lower[i]);
    if (idx === -1) return false;
    data.push(idx);
  }
  return polymod(hrpExpand(hrp).concat(data)) === BECH32M_CONST;
}

/**
 * Generates a 100% spec-compliant, Bech32m-checksummed Nervos CKB Testnet (`ckt1...`)
 * Full Address (CKB2021 format 0x00 + SECP256K1_BLAKE160 default lock code_hash + type 0x01 + 20-byte args)
 * deterministically from any verified wallet address or Passkey credential seed.
 * Accepted by https://faucet.nervos.org/ and Pudge Testnet Explorer.
 */
export function deriveValidCkbTestnetAddress(seedInput: string): string {
  // Official Nervos CKB SECP256K1_BLAKE160_SIGHASH_ALL system lock code_hash
  const SECP256K1_BLAKE160_CODE_HASH = Buffer.from(
    '9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8',
    'hex'
  );
  // 20-byte args derived deterministically from verified identity seed
  const args = crypto.createHash('sha256').update(`etra-ckb-lock:${seedInput.toLowerCase()}`).digest().subarray(0, 20);

  // Full Address payload: [0x00] + [32-byte code_hash] + [0x01 (type)] + [20-byte args]
  const payload = Buffer.concat([
    Buffer.from([0x00]),
    SECP256K1_BLAKE160_CODE_HASH,
    Buffer.from([0x01]),
    args,
  ]);

  const words = convertBits(payload, 8, 5, true);
  const checksum = createChecksum('ckt', words);
  const combined = words.concat(checksum);
  return 'ckt1' + combined.map((w) => CHARSET[w]).join('');
}
