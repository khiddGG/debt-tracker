export function formatPHPServer(amount: string | number | null | undefined): string {
  const n = Number(amount ?? 0);
  return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", minimumFractionDigits: 2 }).format(n);
}
