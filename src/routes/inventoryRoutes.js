import express from 'express';
import {
  getInventory,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
} from '../controllers/inventoryController.js';
import {
  validateCreateProduct,
  validateUpdateProduct,
  validateObjectId,
} from '../middleware/validateProduct.js';

const router = express.Router();

/**
 * GET /api/inventory
 * Paginated inventory listing with filtering, searching, and sorting.
 */
router.get('/', getInventory);

/**
 * GET /api/inventory/:id
 * Retrieve a single product by ID.
 */
router.get('/:id', validateObjectId, getProductById);

/**
 * POST /api/inventory
 * Create a new product.
 */
router.post('/', validateCreateProduct, createProduct);

/**
 * PUT /api/inventory/:id
 * Update an existing product.
 */
router.put('/:id', validateObjectId, validateUpdateProduct, updateProduct);

/**
 * DELETE /api/inventory/:id
 * Delete a product by ID.
 */
router.delete('/:id', validateObjectId, deleteProduct);

export default router;