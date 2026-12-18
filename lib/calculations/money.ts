export function toCents(amount: string | number): bigint {
  const s = typeof amount === "number" ? amount.toFixed(2) : String(amount).trim();
  const negative = s.startsWith("-");
  const clean = s.replace(/[^0-9.]/g, "");
  const [whole = "0", frac = ""] = clean.split(".");
  const frac2 = (frac + "00").slice(0, 2);
  const cents = BigInt(whole || "0") * 100n + BigInt(frac2 || "0");
  return negative ? -cents : cents;
}

export function fromCents(cents: bigint): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const whole = abs / 100n;
  const frac = abs % 100n;
  return `${negative ? "-" : ""}${whole.toString()}.${frac.toString().padStart(2, "0")}`;
}

export function addMoney(...amounts: (string | number)[]): string {
  return fromCents(amounts.reduce<bigint>((a, b) => a + toCents(b), 0n));
}

export function subMoney(a: string | number, b: string | number): string {
  return fromCents(toCents(a) - toCents(b));
}

export function mulMoney(amount: string | number, factor: string | number): string {
  // factor may be percent or scalar; use cents * (factor_cents) / 100 for percent-like precision
  const a = toCents(amount);
  const f = toCents(factor);
  // (a cents) * (f cents / 100) => a*f/100 cents
  return fromCents((a * f) / 100n);
}

export function percentOf(amount: string | number, percent: string | number): string {
  const a = toCents(amount);
  const p = toCents(percent); // e.g. 5.00% => 500 cents-as-units
  // a * p / 10000 because p is scaled by 100
  return fromCents((a * p) / 10000n);
}

export function cmpMoney(a: string | number, b: string | number): number {
  const da = toCents(a);
  const db = toCents(b);
  if (da < db) return -1;
  if (da > db) return 1;
  return 0;
}

export function isZero(a: string | number): boolean { return toCents(a) === 0n; }
export function isPositive(a: string | number): boolean { return toCents(a) > 0n; }
export function isNegative(a: string | number): boolean { return toCents(a) < 0n; }

export function minMoney(a: string | number, b: string | number): string {
  return cmpMoney(a, b) <= 0 ? fromCents(toCents(a)) : fromCents(toCents(b));
}

export function maxMoney(a: string | number, b: string | number): string {
  return cmpMoney(a, b) >= 0 ? fromCents(toCents(a)) : fromCents(toCents(b));
}

export function formatPHP(amount: string | number): string {
  const n = Number(typeof amount === "string" ? amount : amount.toFixed(2));
  return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", minimumFractionDigits: 2 }).format(n);
}

export function toMoneyInput(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "0.00";
  return fromCents(toCents(value));
}
