/**
 * Format ASCII complexity/math expressions into proper typographic notation
 * purely for frontend presentation (never alters stored backend data).
 */
export function formatMath(text: string): string {
  return text
    .replace(/\bO\(n\^2\)/gi, "O(n²)")
    .replace(/\bO\(n\^3\)/gi, "O(n³)")
    .replace(/\bO\(2\^n\)/gi, "O(2ⁿ)")
    .replace(/\bn\^2\b/g, "n²")
    .replace(/\bn\^3\b/g, "n³")
    .replace(/\bO\(V\+E\)/g, "O(V + E)")
    .replace(/\bO\(n\*amt\)/gi, "O(n · amt)");
}
