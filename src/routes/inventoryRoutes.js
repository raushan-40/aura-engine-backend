import express from 'express';
import { getInventory } from '../controllers/inventoryController.js';

const router = express.Router();

/**
 * GET /api/inventory
 * Paginated inventory listing with filtering, searching, and sorting.
 */
router.get('/', getInventory);

export default router;