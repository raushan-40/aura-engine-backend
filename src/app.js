import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import inventoryRoutes from './routes/inventoryRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';

/**
 * Build and configure the Express app.
 * Separated from server.js for clean testability.
 */
function createApp() {
  const app = express();

  // Security headers & metadata
  app.disable('x-powered-by');

  // JSON body parser (1mb limit)
  app.use(express.json({ limit: '1mb' }));

  // CORS — allow origin from CLIENT_URL env or '*' for local dev
  const corsOptions = {
    origin: process.env.CLIENT_URL || '*',
    credentials: true,
  };
  app.use(cors(corsOptions));

  // Health check endpoint
  app.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      service: 'Aura Engine API',
      uptime: process.uptime(),
      dbState: {
        readyState: mongoose.connection.readyState,
      },
    });
  });

  // API info endpoint
  app.get('/', (req, res) => {
    res.json({
      service: 'Aura Engine API',
      status: 'running',
      endpoints: ['/health', '/api/inventory', '/api/analytics'],
    });
  });

  // API routes — mount at /api/inventory
  app.use('/api/inventory', inventoryRoutes);

  // Analytics route — mount at /api/analytics
  app.use('/api/analytics', analyticsRoutes);

  // 404 handler — unknown routes
  app.use((req, res) => {
    res.status(404).json({
      error: {
        message: `Not Found: ${req.method} ${req.originalUrl}`,
        status: 404,
      },
    });
  });

  // Centralized error-handling middleware
  // Returns JSON with error message, hiding stack traces in production
  app.use((err, req, res, next) => {
    console.error('⚠️ Error:', err);

    // Handle Mongoose errors
    if (err.name === 'ValidationError') {
      return res.status(400).json({
        error: {
          message: 'Validation failed',
          details: Object.values(err.errors).map((e) => ({
            field: e.path,
            message: e.message,
          })),
          status: 400,
        },
      });
    }

    if (err.name === 'CastError') {
      return res.status(400).json({
        error: {
          message: 'Invalid product ID format.',
          status: 400,
        },
      });
    }

    // Handle malformed JSON body (SyntaxError from express.json)
    if (err.status === 400 && err.type === 'entity.parsing') {
      return res.status(400).json({
        error: {
          message: 'Invalid JSON in request body',
          status: 400,
        },
      });
    }

    // Handle other 4xx errors
    if (err.status >= 400 && err.status < 500) {
      return res.status(err.status).json({
        error: {
          message: err.message || 'Client error',
          status: err.status,
        },
      });
    }

    res.status(err.status || 500).json({
      error: {
        message:
          process.env.NODE_ENV === 'production'
            ? 'Internal Server Error'
            : err.message,
        status: err.status || 500,
      },
    });
  });

  return app;
}

export default createApp;