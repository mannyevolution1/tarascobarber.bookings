export const DRIVING_FEE = 15;
export const mobilePrice = (studio: number) => (Math.round(studio * 100) + DRIVING_FEE * 100) / 100;
export const withTip = (subtotal: number, tip: number) =>
  (Math.round(subtotal * 100) + Math.round(tip * 100)) / 100;

export function parseTip(value: unknown): number | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const dollars = String(value).trim().replace(",", ".");
  if (!/^(?:\d{1,4}(?:\.\d{0,2})?|\.\d{1,2})$/.test(dollars)) return null;
  return Number(dollars);
}
