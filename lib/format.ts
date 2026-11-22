// Display helpers. Unknown (null) shows as "–", never 0.

export function fmt(n: number | null | undefined, dp = 0): string {
  if (n == null) return "–";
  return n.toLocaleString("en-US", { maximumFractionDigits: dp, minimumFractionDigits: 0 });
}

const SYMBOLS: Record<string, string> = { USD: "$", EUR: "€", GBP: "£" };

export function money(n: number | null | undefined, currency = "USD"): string {
  if (n == null) return "–";
  const sym = SYMBOLS[currency.toUpperCase()];
  const v = n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return sym ? `${sym}${v}` : `${v} ${currency}`;
}
