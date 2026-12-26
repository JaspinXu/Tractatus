/** 精确有理数。0.1 + 0.2 就是 0.3：一门“说清楚”的语言不能在这里含糊。 */
export class Rat {
  readonly n: bigint;
  readonly d: bigint;

  constructor(n: bigint, d = 1n) {
    if (d === 0n) throw new RangeError('division by zero');
    if (d < 0n) {
      n = -n;
      d = -d;
    }
    let a = n < 0n ? -n : n;
    let b = d;
    while (b) [a, b] = [b, a % b];
    const g = a || 1n;
    this.n = n / g;
    this.d = d / g;
  }

  /** 读 "12"、"0.05"、"-3"、"1/3"。 */
  static of(s: string | number): Rat {
    const text = String(s);
    const slash = text.indexOf('/');
    if (slash >= 0) return new Rat(BigInt(text.slice(0, slash)), BigInt(text.slice(slash + 1)));
    const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
    if (!m) throw new SyntaxError(`not a number: ${text}`);
    const frac = m[3] ?? '';
    const v = new Rat(BigInt(m[2] + frac), 10n ** BigInt(frac.length));
    return m[1] ? v.neg() : v;
  }

  neg() { return new Rat(-this.n, this.d); }
  add(o: Rat) { return new Rat(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o: Rat) { return new Rat(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o: Rat) { return new Rat(this.n * o.n, this.d * o.d); }
  div(o: Rat) { return new Rat(this.n * o.d, this.d * o.n); }
  cmp(o: Rat): number {
    const x = this.n * o.d - o.n * this.d;
    return x < 0n ? -1 : x > 0n ? 1 : 0;
  }
  get sign() { return this.n < 0n ? -1 : this.n > 0n ? 1 : 0; }
  get isInt() { return this.d === 1n; }
  floor(): bigint {
    const q = this.n / this.d;
    return this.n < 0n && this.n % this.d !== 0n ? q - 1n : q;
  }
  toNumber() { return Number(this.n) / Number(this.d); }

  /** 规范写法，用作键："30"、"-1/3"。 */
  toString(): string { return this.d === 1n ? `${this.n}` : `${this.n}/${this.d}`; }

  /** 给人看的写法：能写成有限小数就写小数，否则写分数。 */
  show(): string {
    let d = this.d;
    let twos = 0;
    let fives = 0;
    while (d % 2n === 0n) { d /= 2n; twos++; }
    while (d % 5n === 0n) { d /= 5n; fives++; }
    if (d !== 1n) return this.toString();
    const places = Math.max(twos, fives);
    if (!places) return `${this.n}`;
    const abs = this.n < 0n ? -this.n : this.n;
    const digits = ((abs * 10n ** BigInt(places)) / this.d).toString().padStart(places + 1, '0');
    return `${this.n < 0n ? '-' : ''}${digits.slice(0, -places)}.${digits.slice(-places)}`;
  }
}

export const ZERO = new Rat(0n);
export const ONE = new Rat(1n);

export function holds(op: '=' | '!=' | '<' | '<=' | '>' | '>=', c: number): boolean {
  switch (op) {
    case '=': return c === 0;
    case '!=': return c !== 0;
    case '<': return c < 0;
    case '<=': return c <= 0;
    case '>': return c > 0;
    case '>=': return c >= 0;
  }
}
