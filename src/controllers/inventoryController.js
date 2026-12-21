import { Product } from '../models/Product.js';

/**
 * Canonical category list — must stay in sync with seed.js CATEGORIES.
 * Used for case-insensitive category filtering while preserving IXSCAN on { category: 1, price: -1 }.
 */
const CATEGORIES = Object.freeze([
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
const categoryLookup = new Map(
  CATEGORIES.map((cat) => [cat.toLowerCase(), cat])
);

/**
 * Sort field allowlist with corresponding Mongoose sort spec defaults.
 * Includes deterministic tie-breaker {_id: 1} to prevent pagination gaps/repeats.
 */
const ALLOWED_SORT_FIELDS = new Set([
  'price',
  'cost',
  'stockQuantity',
  'reorderLevel',
  'productName',
  'category',
  'sku',
  'lastUpdated',
]);

/**
 * Escape regex metacharacters to prevent ReDoS/invalid-regex errors.
 * @param {string} str - The input string to escape.
 * @returns {string} - Escaped regex-safe string.
 */
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Parse positive integer with default and optional cap.
 * @param {string|undefined} value - Query string value.
 * @param {number} defaultValue - Default if invalid/empty.
 * @param {number} maxValue - Maximum allowed (optional).
 * @returns {number} - Parsed positive integer.
 */
function parsePositiveInt(value, defaultValue, maxValue = Infinity) {
  if (value === undefined || value === null || value === '') {
    return defaultValue;
  }
  const parsed = parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed < 1) {
    return defaultValue;
  }
  return Math.min(parsed, maxValue);
}

/**
 * Build sort object from allowlist.
 * @param {string|undefined} sortParam - Sort parameter (e.g., "-price", "productName").
 * @returns {object} - MongoDB sort spec.
 */
function buildSortObj(sortParam) {
  if (!sortParam) {
    return { sku: 1, _id: 1 };
  }

  const descMatch = sortParam.match(/^(-)([^-]+)$/);
  const field = descMatch ? descMatch[2] : sortParam;
  const multiplier = descMatch ? -1 : 1;

  if (!ALLOWED_SORT_FIELDS.has(field)) {
    // Invalid sort field — return default with tie-breaker
    return { sku: 1, _id: 1 };
  }

  // Include _id as tie-breaker to ensure stable pagination
  return { [field]: multiplier, _id: 1 };
}

/**
 * GET /api/inventory
 * Paginated inventory listing with filtering, searching, and sorting.
 * Returns data + pagination metadata.
 */
export async function getInventory(req, res, next) {
  try {
    // Pagination: page (default 1), limit (default 50, max 200)
    const page = parsePositiveInt(req.query.page, 1);
    const limit = parsePositiveInt(req.query.limit, 50, 200);
    const skip = (page - 1) * limit;

    // Build filter object
    const filter = {};

    // Category: case-insensitive canonicalization to preserve IXSCAN
    if (req.query.category) {
      const lowerInput = req.query.category.toLowerCase();
      const canonical = categoryLookup.get(lowerInput);
      if (canonical) {
        filter.category = canonical;
      }
      // Unknown category → returns empty data array (handled by count = 0)
    }

    // Search: escaped regex for productName and sku (partial matching)
    if (req.query.search) {
      const searchInput = String(req.query.search).trim();
      if (searchInput.length > 0) {
        const escaped = escapeRegex(searchInput);
        // Case-insensitive partial match on productName and sku
        filter.$or = [
          { productName: { $regex: escaped, $options: 'i' } },
          { sku: { $regex: escaped, $options: 'i' } },
        ];
      }
    }

    // minPrice / maxPrice (price range)
    if (req.query.minPrice !== undefined) {
      const min = Number(req.query.minPrice);
      if (!Number.isNaN(min) && min >= 0) {
        filter.price = { ...filter.price, $gte: min };
      }
    }
    if (req.query.maxPrice !== undefined) {
      const max = Number(req.query.maxPrice);
      if (!Number.isNaN(max) && max >= 0) {
        filter.price = { ...filter.price, $lte: max };
      }
    }

    // minStock / maxStock
    if (req.query.minStock !== undefined) {
      const min = Number(req.query.minStock);
      if (!Number.isNaN(min) && min >= 0) {
        filter.stockQuantity = { ...filter.stockQuantity, $gte: min };
      }
    }
    if (req.query.maxStock !== undefined) {
      const max = Number(req.query.maxStock);
      if (!Number.isNaN(max) && max >= 0) {
        filter.stockQuantity = { ...filter.stockQuantity, $lte: max };
      }
    }

    // Build sort object with deterministic tie-breaker
    const sortObj = buildSortObj(req.query.sort);

    // Execute paginated query and count in parallel
    const [totalRecords, data] = await Promise.all([
      Product.countDocuments(filter),
      Product.find(filter)
        .sort(sortObj)
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
    ]);

    // Compute pagination metadata
    const totalPages = Math.ceil(totalRecords / limit) || 1;
    const currentPage = page > totalPages ? totalPages : page;

    // Edge case: page > totalPages → empty data, hasNextPage: false
    const hasNextPage = currentPage < totalPages;

    res.status(200).json({
      data,
      pagination: {
        totalRecords,
        totalPages,
        currentPage,
        hasNextPage,
      },
    });
  } catch (error) {
    next(error);
  }
}