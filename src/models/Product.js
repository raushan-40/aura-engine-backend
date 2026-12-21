import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    sku: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    productName: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    cost: {
      type: Number,
      required: true,
      min: 0,
    },
    stockQuantity: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    reorderLevel: {
      type: Number,
      required: true,
      min: 0,
      default: 20,
    },
    lastUpdated: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    autoIndex: process.env.NODE_ENV !== 'production',
  }
);

/**
 * Schema-level invariant check on save: price >= cost.
 * Note: Phase 4 will also enforce price >= cost and stockQuantity >= 0 at the HTTP boundary
 * using Zod/Joi validation middleware so update routes are covered cleanly without Mongoose
 * `this` update-query context pitfalls.
 */
productSchema.pre('save', function (next) {
  if (this.price < this.cost) {
    return next(new Error(`Validation error: price (${this.price}) cannot be less than cost (${this.cost}).`));
  }
  next();
});

// --- INDEXING STRATEGY ---
// 1. sku: unique: true automatically creates the unique index on sku. DO NOT add a duplicate productSchema.index({ sku: 1 }).
// 2. category & price compound index: covers both category filtering and category + sort={ price: -1 } by index prefix rule.
productSchema.index({ category: 1, price: -1 });

// 3. productName: B-tree ascending index for exact/prefix/sorting on productName.
// Note on Text Index vs B-tree:
// A text index ({ productName: 'text' }) enables full-text search operators ($text, $search) with token stemming and relevance scoring,
// but has write amplification overhead and cannot be easily combined with certain range/sort operations without composite constraints.
// For Aura Engine, a B-tree index ({ productName: 1 }) combined with regex queries (?search=laptop) or exact lookups
// provides predictable performance, prefix matching, and seamless sorting without index bloat or full-text scoring overhead.
productSchema.index({ productName: 1 });

// 4. stockQuantity: ascending index to keep Phase 3's Top 10 lowest-stock aggregation / low-stock queries fast.
productSchema.index({ stockQuantity: 1 });

export const Product = mongoose.model('Product', productSchema);
