import express from 'express';
import { getAnalytics } from '../controllers/analyticsController.js';

const router = express.Router();

/**
 * GET /api/analytics
 * Returns summary KPIs, restock priority list, and category valuation.
 * Supports optional ?category=<name> filter.
 */
router.get('/', getAnalytics);

export default router;