/**
 * Canonical category list — must stay in sync with seed.js CATEGORIES.
 * Used for case-insensitive category filtering while preserving IXSCAN on { category: 1, price: -1 }.
 */
export const CATEGORIES = Object.freeze([
  'Electronics',
  'Audio & Accessories',
  'Computers & Laptops',
  'Apparel',
  'Home & Kitchen',
  'Office Supplies',
  'Industrial',
  'Health & Personal Care',
]);

/**
 * Build a case-insensitive lookup map: lowercase → canonical case.
 */
export const categoryLookup = new Map(
  CATEGORIES.map((cat) => [cat.toLowerCase(), cat])
);

/**
 * Get canonical category name from case-insensitive input.
 * @param {string} input - User-provided category string.
 * @returns {string|null} - Canonical category or null if unknown.
 */
export function getCanonicalCategory(input) {
  if (!input) return null;
  return categoryLookup.get(String(input).toLowerCase()) || null;
}