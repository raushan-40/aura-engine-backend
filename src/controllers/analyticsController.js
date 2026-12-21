import { Product } from '../models/Product.js';
import { getCanonicalCategory } from '../utils/categoryUtils.js';

/**
 * GET /api/analytics
 * Aggregate analytics endpoint returning summary KPIs, restock priority list,
 * and category valuation using a single MongoDB aggregation pipeline with $facet.
 *
 * Optional query parameter: ?category=<name> for filtered dashboards.
 */
export async function getAnalytics(req, res, next) {
  try {
    const categoryFilter = getCanonicalCategory(req.query.category);

    // Build initial $match stage
    const matchStage = {
      $match: {},
    };

    if (categoryFilter) {
      matchStage.$match.category = categoryFilter;
    }

    // Single aggregation pipeline with $facet for parallel outputs
    const pipeline = [
      matchStage,
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                totalSkus: { $sum: 1 },
                totalInventoryValue: { $sum: { $multiply: ['$price', '$stockQuantity'] } },
                totalInventoryCost: { $sum: { $multiply: ['$cost', '$stockQuantity'] } },
                outOfStockItems: {
                  $sum: { $cond: [{ $eq: ['$stockQuantity', 0] }, 1, 0] },
                },
                lowStockItems: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $gt: ['$stockQuantity', 0] },
                          { $lt: ['$stockQuantity', 20] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
              },
            },
            {
              $addFields: {
                totalInventoryValue: { $round: ['$totalInventoryValue', 2] },
                totalInventoryCost: { $round: ['$totalInventoryCost', 2] },
              },
            },
            {
              $project: {
                _id: 0,
                totalSkus: 1,
                totalInventoryValue: 1,
                totalInventoryCost: 1,
                outOfStockItems: 1,
                lowStockItems: 1,
              },
            },
          ],
          restockPriority: [
            {
              $sort: { stockQuantity: 1, reorderLevel: -1, sku: 1 },
            },
            { $limit: 10 },
            {
              $project: {
                _id: 0,
                sku: 1,
                productName: 1,
                category: 1,
                stockQuantity: 1,
                reorderLevel: 1,
                price: 1,
                stockValue: {
                  $round: { $multiply: ['$price', '$stockQuantity'] },
                },
              },
            },
          ],
          categoryValuation: [
            {
              $group: {
                _id: '$category',
                totalValue: { $sum: { $multiply: ['$price', '$stockQuantity'] } },
                skuCount: { $sum: 1 },
                totalUnits: { $sum: '$stockQuantity' },
                outOfStockCount: {
                  $sum: { $cond: [{ $eq: ['$stockQuantity', 0] }, 1, 0] },
                },
              },
            },
            {
              $addFields: {
                totalValue: { $round: ['$totalValue', 2] },
              },
            },
            {
              $sort: { totalValue: -1 },
            },
            {
              $project: {
                _id: 0,
                category: '$_id',
                totalValue: 1,
                skuCount: 1,
                totalUnits: 1,
                outOfStockCount: 1,
              },
            },
            {
              $addFields: {
                percentageShare: 0,
              },
            },
          ],
        },
      },
      {
        $addFields: {
          grandTotalValue: {
            $sum: {
              $map: {
                input: '$categoryValuation',
                as: 'cat',
                in: '$$cat.totalValue',
              },
            },
          },
        },
      },
      {
        $project: {
          summary: 1,
          restockPriority: 1,
          categoryValuation: {
            $map: {
              input: '$categoryValuation',
              as: 'cat',
              in: {
                category: '$$cat.category',
                totalValue: '$$cat.totalValue',
                percentageShare: {
                  $round: [
                    { $cond: [{ $eq: ['$grandTotalValue', 0] }, 0, { $divide: ['$$cat.totalValue', '$grandTotalValue'] }] },
                    2,
                  ],
                },
                skuCount: '$$cat.skuCount',
                totalUnits: '$$cat.totalUnits',
                outOfStockCount: '$$cat.outOfStockCount',
              },
            },
          },
        },
      },
      {
        $project: {
          summary: 1,
          restockPriority: 1,
          categoryValuation: 1,
        },
      },
    ];

    const [result] = await Product.aggregate(pipeline, { allowDiskUse: true });

    // Handle empty result case (no documents matched)
    if (!result) {
      res.status(200).json({
        summary: {
          totalSkus: 0,
          totalInventoryValue: 0,
          totalInventoryCost: 0,
          outOfStockItems: 0,
          lowStockItems: 0,
        },
        restockPriority: [],
        categoryValuation: [],
        meta: {
          categoryFilter: categoryFilter || null,
          generatedAt: new Date().toISOString(),
        },
      });
      return;
    }

    const response = {
      summary: result.summary?.[0] || {
        totalSkus: 0,
        totalInventoryValue: 0,
        totalInventoryCost: 0,
        outOfStockItems: 0,
        lowStockItems: 0,
      },
      restockPriority: result.restockPriority || [],
      categoryValuation: result.categoryValuation || [],
      meta: {
        categoryFilter: categoryFilter || null,
        generatedAt: new Date().toISOString(),
      },
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}