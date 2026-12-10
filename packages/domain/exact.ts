function gcd(a: bigint, b: bigint): bigint {
  while (b !== 0n) [a, b] = [b, a % b];
  return a < 0n ? -a : a;
}

export class Fraction {
  readonly n: bigint;
  readonly d: bigint;

  constructor(n: bigint, d = 1n) {
    if (d <= 0n) throw new RangeError("positive denominator required");
    const divisor = gcd(n, d);
    this.n = n / divisor;
    this.d = d / divisor;
  }

  add(other: Fraction) { return new Fraction(this.n * other.d + other.n * this.d, this.d * other.d); }
  subtract(other: Fraction) { return this.add(new Fraction(-other.n, other.d)); }
  multiply(other: Fraction) { return new Fraction(this.n * other.n, this.d * other.d); }
  divide(other: Fraction) { return new Fraction(this.n * other.d, this.d * other.n); }
  compare(other: Fraction) { return Math.sign(Number(this.n * other.d - other.n * this.d)); }
  encode() { return `${this.n}/${this.d}`; }
  floor() { return this.n / this.d; }
  ceil() { return (this.n + this.d - 1n) / this.d; }

  static decimal(value: string) {
    const match = /^(\d{1,14})(?:\.(\d{1,8}))?$/.exec(value);
    if (!match) return undefined;
    const [whole, decimals] = [match[1], match[2] ?? ""];
    return new Fraction(BigInt(whole + decimals), 10n ** BigInt(decimals.length));
  }

  static decode(value: string) {
    const match = /^(\d+)\/(\d+)$/.exec(value);
    return match ? new Fraction(BigInt(match[1]!), BigInt(match[2]!)) : undefined;
  }
}

const Kannada = "೦೧೨೩೪೫೬೭೮೯";
export const normalize = (text: string) => text.normalize("NFC").trim();
export const digits = (text: string) => text.replace(/[೦-೯]/g, digit => String(Kannada.indexOf(digit)));

export function parseArea(text: string): Fraction | undefined {
  const raw = digits(normalize(text)).toLowerCase();
  const compound = /^(\d{1,8})\s*(?:acres?|ಎಕರೆ)(?:\s*,\s*|\s+and\s+|\s+)(\d{1,2})\s*(?:guntas?|ಗುಂಟೆ)$/.exec(raw);
  if (compound && Number(compound[2]) < 40) return new Fraction(BigInt(compound[1]!) * 40n + BigInt(compound[2]!), 40n);
  const match = /^(\d{1,8}(?:\.\d{1,8})?)\s*(acres?|ಎಕರೆ|guntas?|ಗುಂಟೆ|sq\.?\s*ft\.?|square feet|ಚದರ ಅಡಿ)$/.exec(raw);
  if (!match) return undefined;
  const area = Fraction.decimal(match[1]!)!;
  if (["gunta", "guntas", "ಗುಂಟೆ"].includes(match[2]!)) return area.divide(new Fraction(40n));
  if (match[2]!.startsWith("sq") || match[2] === "ಚದರ ಅಡಿ") return area.divide(new Fraction(43560n));
  return area;
}

