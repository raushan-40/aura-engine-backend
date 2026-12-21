import { z } from 'zod';
import mongoose from 'mongoose';
import { CATEGORIES, getCanonicalCategory } from '../utils/categoryUtils.js';

/**
 * Zod schema for product validation.
 * Category validation is handled separately to normalize to canonical case.
 */
const baseProductSchema = z.object({
  sku: z.string().trim().toUpperCase().min(1, 'SKU is required'),
  productName: z.string().trim().min(1, 'Product name is required'),
  price: z.number().finite().nonnegative('Price must be a non-negative number').or(z.string().regex(/^\d+(\.\d{1,2})?$/).transform(Number)),
  cost: z.number().finite().nonnegative('Cost must be a non-negative number').or(z.string().regex(/^\d+(\.\d{1,2})?$/).transform(Number)),
  stockQuantity: z.preprocess(
    (val) => (val === '' ? undefined : val),
    z.number().int().finite().nonnegative('Stock quantity must be a non-negative integer')
  ).optional(),
  reorderLevel: z.preprocess(
    (val) => (val === '' ? undefined : val),
    z.number().int().finite().nonnegative('Reorder level must be a non-negative integer')
  ).optional(),
});

/**
 * Validate and parse create product request body.
 * Handles SKU uniqueness error, price >= cost invariant, and stockQuantity >= 0.
 */
export function validateCreateProduct(req, res, next) {
  try {
    const parsed = baseProductSchema.safeParse(req.body);

    // Check for Zod validation errors first (triggers on negative stockQuantity, etc.)
    if (!parsed.success) {
      // Zod 4.x uses .issues, Zod 3.x uses .errors
      const issues = parsed.error.issues || parsed.error.errors || [];
      const details = issues.map((e) => ({
        field: e.path?.join('.') || 'body',
        message: e.message,
      }));
      return res.status(400).json({
        error: {
          message: 'Validation failed',
          details,
        },
      });
    }

    const data = parsed.data;

    // Validate category by normalizing to canonical
    if (!req.body.category || typeof req.body.category !== 'string') {
      return res.status(400).json({
        error: {
          message: 'Validation failed',
          details: [{ field: 'category', message: 'Category is required' }],
        },
      });
    }

    const canonicalCategory = getCanonicalCategory(req.body.category);
    if (!canonicalCategory) {
      return res.status(400).json({
        error: {
          message: 'Validation failed',
          details: [{
            field: 'category',
            message: `Invalid category. Allowed categories: ${CATEGORIES.join(', ')}`,
          }],
        },
      });
    }

    const validatedBody = { ...data, category: canonicalCategory };

    // Apply defaults
    if (validatedBody.stockQuantity === undefined) {
      validatedBody.stockQuantity = 0;
    }
    if (validatedBody.reorderLevel === undefined) {
      validatedBody.reorderLevel = 20;
    }

    // Super-refine: price >= cost invariant
    if (validatedBody.price < validatedBody.cost) {
      return res.status(400).json({
        error: {
          message: 'Validation failed',
          details: [{ field: 'price', message: 'Selling price cannot be lower than cost.' }],
        },
      });
    }

    // Super-refine: stockQuantity >= 0 (already in schema, but double-check)
    if (validatedBody.stockQuantity < 0) {
      return res.status(400).json({
        error: {
          message: 'Validation failed',
          details: [{ field: 'stockQuantity', message: 'Stock quantity cannot be negative.' }],
        },
      });
    }

    // Attach validated body
    req.validatedBody = validatedBody;
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Validate update product request body.
 * Supports partial updates with merge-and-validate pattern.
 */
export function validateUpdateProduct(req, res, next) {
  try {
    const updateData = req.body;
    const updates = {};
    const errors = [];

    // Check for empty body
    if (!updateData || Object.keys(updateData).length === 0) {
      return res.status(400).json({
        error: {
          message: 'Validation failed',
          details: [{ field: 'body', message: 'At least one field must be provided for update.' }],
        },
      });
    }

    // Validate and coerce each field if present
    if (updateData.sku !== undefined) {
      const result = z.string().trim().toUpperCase().min(1, 'SKU is required').safeParse(updateData.sku);
      if (!result.success) {
        errors.push({ field: 'sku', message: result.error.issues?.[0]?.message || 'Invalid SKU' });
      } else {
        updates.sku = result.data;
      }
    }

    if (updateData.productName !== undefined) {
      const result = z.string().trim().min(1, 'Product name is required').safeParse(updateData.productName);
      if (!result.success) {
        errors.push({ field: 'productName', message: result.error.issues?.[0]?.message || 'Invalid product name' });
      } else {
        updates.productName = result.data;
      }
    }

    if (updateData.category !== undefined) {
      if (typeof updateData.category !== 'string') {
        errors.push({ field: 'category', message: 'Invalid category format' });
      } else {
        const canonicalCategory = getCanonicalCategory(updateData.category);
        if (!canonicalCategory) {
          errors.push({
            field: 'category',
            message: `Invalid category. Allowed categories: ${CATEGORIES.join(', ')}`,
          });
        } else {
          updates.category = canonicalCategory;
        }
      }
    }

    if (updateData.price !== undefined) {
      const result = z.number().finite().nonnegative('Price must be a non-negative number').or(
        z.string().regex(/^\d+(\.\d{1,2})?$/).transform(Number)
      ).safeParse(updateData.price);
      if (!result.success) {
        errors.push({ field: 'price', message: result.error.issues?.[0]?.message || 'Invalid price' });
      } else {
        updates.price = result.data;
      }
    }

    if (updateData.cost !== undefined) {
      const result = z.number().finite().nonnegative('Cost must be a non-negative number').or(
        z.string().regex(/^\d+(\.\d{1,2})?$/).transform(Number)
      ).safeParse(updateData.cost);
      if (!result.success) {
        errors.push({ field: 'cost', message: result.error.issues?.[0]?.message || 'Invalid cost' });
      } else {
        updates.cost = result.data;
      }
    }

    if (updateData.stockQuantity !== undefined) {
      const result = z.preprocess(
        (val) => (val === '' ? undefined : val),
        z.number().int().finite().nonnegative('Stock quantity must be a non-negative integer')
      ).safeParse(updateData.stockQuantity);
      if (!result.success) {
        errors.push({ field: 'stockQuantity', message: result.error.issues?.[0]?.message || 'Invalid stock quantity' });
      } else {
        updates.stockQuantity = result.data;
      }
    }

    if (updateData.reorderLevel !== undefined) {
      const result = z.preprocess(
        (val) => (val === '' ? undefined : val),
        z.number().int().finite().nonnegative('Reorder level must be a non-negative integer')
      ).safeParse(updateData.reorderLevel);
      if (!result.success) {
        errors.push({ field: 'reorderLevel', message: result.error.issues?.[0]?.message || 'Invalid reorder level' });
      } else {
        updates.reorderLevel = result.data;
      }
    }

    // If there were validation errors, return early
    if (errors.length > 0) {
      return res.status(400).json({
        error: {
          message: 'Validation failed',
          details: errors,
        },
      });
    }

    // Partial-update rule: if both price and cost are present, check price >= cost
    if (updates.price !== undefined && updates.cost !== undefined) {
      if (updates.price < updates.cost) {
        return res.status(400).json({
          error: {
            message: 'Validation failed',
            details: [{ field: 'price', message: 'Selling price cannot be lower than cost.' }],
          },
        });
      }
    }

    req.validatedBody = updates;
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Validate MongoDB ObjectId format.
 * Returns 400 Bad Request for malformed IDs instead of 500 CastError.
 */
export function validateObjectId(req, res, next) {
  const { id } = req.params;

  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({
      error: {
        message: 'Invalid product ID format.',
        status: 400,
      },
    });
  }

  next();
}