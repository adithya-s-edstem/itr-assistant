/** Format a rupee amount in the Indian numbering system (e.g. 12,34,567). */
export function formatINR(amount: number): string {
  const rounded = Math.round(amount) || 0; // normalize -0 to 0
  return "₹" + rounded.toLocaleString("en-IN");
}

/** Compact label like "₹12.75L" or "₹1.2Cr" for headline figures. */
export function formatCompactINR(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 10000000) return `₹${(amount / 10000000).toFixed(2)}Cr`;
  if (abs >= 100000) return `₹${(amount / 100000).toFixed(2)}L`;
  return formatINR(amount);
}
