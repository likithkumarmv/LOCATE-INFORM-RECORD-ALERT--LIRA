import { createHash } from "node:crypto";

/** RFC 9162 Merkle tree hashing (spec R06): leaf = SHA256(0x00 || data), node = SHA256(0x01 || left || right). */
const sha = (...parts: Buffer[]) => createHash("sha256").update(Buffer.concat(parts)).digest();
export const leafHash = (data: Buffer | string) => sha(Buffer.from([0]), Buffer.from(data)).toString("hex");
const node = (left: Buffer, right: Buffer) => sha(Buffer.from([1]), left, right);
const hex = (value: string) => Buffer.from(value, "hex");
/** Largest power of two strictly less than n (RFC 9162 §2.1.1). */
const split = (n: number) => { let k = 1; while (k * 2 < n) k *= 2; return k; };

function root(leaves: Buffer[]): Buffer {
  if (leaves.length === 0) return sha();
  if (leaves.length === 1) return leaves[0]!;
  const k = split(leaves.length);
  return node(root(leaves.slice(0, k)), root(leaves.slice(k)));
}
export const rootHash = (leaves: string[]) => root(leaves.map(hex)).toString("hex");

/** Inclusion proof for leaf `index` in the tree of the first `leaves.length` leaves (RFC 9162 §2.1.3). */
export function inclusionProof(index: number, leaves: string[]): string[] {
  const walk = (m: number, items: Buffer[]): Buffer[] => {
    if (items.length <= 1) return [];
    const k = split(items.length);
    return m < k ? [...walk(m, items.slice(0, k)), root(items.slice(k))] : [...walk(m - k, items.slice(k)), root(items.slice(0, k))];
  };
  if (index < 0 || index >= leaves.length) throw new RangeError("leaf outside tree");
  return walk(index, leaves.map(hex)).map(item => item.toString("hex"));
}

/** Verifies an inclusion proof against a root (RFC 9162 §2.1.3.2). */
export function verifyInclusion(index: number, size: number, leaf: string, proof: string[], expectedRoot: string): boolean {
  if (index >= size) return false;
  let fn = index, sn = size - 1, r = hex(leaf);
  for (const item of proof) {
    const p = hex(item);
    if (sn === 0) return false;
    if (fn % 2 === 1 || fn === sn) {
      r = node(p, r);
      if (fn % 2 === 0) while (fn % 2 === 0 && fn !== 0) { fn >>= 1; sn >>= 1; }
    } else r = node(r, p);
    fn >>= 1; sn >>= 1;
  }
  return sn === 0 && r.toString("hex") === expectedRoot;
}

/** Codes are read out and typed by people: ignore dashes and spaces, and read O as 0 and I or L as 1. */
export const normalizeReceiptCode = (code: string) => code.toUpperCase().replace(/[-\s]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");

/** Crockford base32 receipt code: 9 symbols plus a mod-37 check symbol (spec R07). */
const crockford = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const checkSymbols = crockford + "*~$=U";
export function receiptCode(seedHex: string): string {
  const bits = BigInt("0x" + seedHex.slice(0, 12)) & ((1n << 45n) - 1n);
  let value = bits, body = "";
  for (let i = 0; i < 9; i++) { body = crockford[Number(value & 31n)] + body; value >>= 5n; }
  return body + checkSymbols[Number(bits % 37n)];
}
export function validReceiptCode(code: string): boolean {
  const clean = normalizeReceiptCode(code);
  if (!/^[0-9A-HJKMNP-TV-Z]{9}[0-9A-HJKMNP-TV-Z*~$=U]$/.test(clean)) return false;
  let value = 0n;
  for (const char of clean.slice(0, 9)) value = value * 32n + BigInt(crockford.indexOf(char));
  return checkSymbols[Number(value % 37n)] === clean[9];
}

