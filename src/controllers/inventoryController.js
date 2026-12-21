import { Product } from '../models/Product.js';
import { getCanonicalCategory } from '../utils/categoryUtils.js';

/**
 * GET /api/inventory/:id
 * Retrieve a single product by ID.
 */
export async function getProductById(req, res, next) {
  try {
    const product = await Product.findById(req.params.id).lean().exec();
    if (!product) {
      return res.status(404).json({
        error: {
          message: 'Product not found',
          status: 404,
        },
      });
    }
    res.status(200).json({ data: product });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/inventory
 * Create a new product.
 */
export async function createProduct(req, res, next) {
  try {
    const productData = {
      ...req.validatedBody,
      lastUpdated: new Date(),
    };

    const product = new Product(productData);
    await product.save();

    res.status(201).json({
      message: 'Product created successfully',
      data: product.toObject(),
    });
  } catch (error) {
    // Handle duplicate SKU (MongoDB duplicate key error)
    if (error.code === 11000) {
      return res.status(409).json({
        error: {
          message: 'A product with this SKU already exists.',
          status: 409,
        },
      });
    }
    next(error);
  }
}

/**
 * PUT /api/inventory/:id
 * Update an existing product.
 * Supports partial updates with merge-and-validate pattern.
 */
export async function updateProduct(req, res, next) {
  try {
    const existing = await Product.findById(req.params.id).exec();
    if (!existing) {
      return res.status(404).json({
        error: {
          message: 'Product not found',
          status: 404,
        },
      });
    }

    const updates = req.validatedBody;

    // Compute effective values for price/cost comparison
    const effectivePrice = updates.price !== undefined ? updates.price : existing.price;
    const effectiveCost = updates.cost !== undefined ? updates.cost : existing.cost;

    // Partial-update rule: check price >= cost for effective values
    if (effectivePrice < effectiveCost) {
      return res.status(400).json({
        error: {
          message: 'Validation failed',
          details: [{ field: 'price', message: 'Selling price cannot be lower than cost.' }],
        },
      });
    }

    // Apply updates
    if (updates.sku !== undefined) existing.sku = updates.sku;
    if (updates.productName !== undefined) existing.productName = updates.productName;
    if (updates.category !== undefined) existing.category = updates.category;
    if (updates.price !== undefined) existing.price = updates.price;
    if (updates.cost !== undefined) existing.cost = updates.cost;
    if (updates.stockQuantity !== undefined) existing.stockQuantity = updates.stockQuantity;
    if (updates.reorderLevel !== undefined) existing.reorderLevel = updates.reorderLevel;
    existing.lastUpdated = new Date();

    try {
      await existing.save();
    } catch (saveError) {
      if (saveError.code === 11000) {
        return res.status(409).json({
          error: {
            message: 'A product with this SKU already exists.',
            status: 409,
          },
        });
      }
      throw saveError;
    }

    res.status(200).json({
      message: 'Product updated successfully',
      data: existing.toObject(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/inventory/:id
 * Delete a product by ID.
 */
export async function deleteProduct(req, res, next) {
  try {
    const product = await Product.findByIdAndDelete(req.params.id).lean().exec();
    if (!product) {
      return res.status(404).json({
        error: {
          message: 'Product not found',
          status: 404,
        },
      });
    }
    res.status(200).json({
      message: 'Product deleted successfully',
      data: product,
    });
  } catch (error) {
    next(error);
  }
}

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
      const canonical = getCanonicalCategory(req.query.category);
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