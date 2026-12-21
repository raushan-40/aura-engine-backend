# Aura Engine API

A high-performance inventory management backend built with Node.js, Express, and MongoDB.

## Service Information

- **Service Name**: Aura Engine
- **Version**: 1.0.0
- **Stack**: Node.js (ESM), Express, MongoDB + Mongoose

## Base URL

```
http://localhost:5000
```

## API Endpoints

### Health Check

- `GET /health` - Service health status and database connection state

### API Info

- `GET /` - API metadata including available endpoints

### Inventory Management

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/inventory` | Paginated inventory listing with filtering, searching, and sorting |
| GET | `/api/inventory/:id` | Retrieve a single product by ID |
| POST | `/api/inventory` | Create a new product |
| PUT | `/api/inventory/:id` | Update an existing product (partial updates supported) |
| DELETE | `/api/inventory/:id` | Delete a product by ID |

### Analytics

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/analytics` | Get inventory analytics summary |

## Query Parameters

### GET /api/inventory

| Parameter | Type | Description |
|-----------|------|-------------|
| `page` | number | Page number (default: 1) |
| `limit` | number | Items per page (default: 50, max: 200) |
| `search` | string | Partial match on product name or SKU |
| `category` | string | Filter by category |
| `minPrice` | number | Minimum price filter |
| `maxPrice` | number | Maximum price filter |
| `minStock` | number | Minimum stock filter |
| `maxStock` | number | Maximum stock filter |
| `sort` | string | Sort field with optional `-` prefix for descending |

### GET /api/analytics

| Parameter | Type | Description |
|-----------|------|-------------|
| `days` | number | Days to analyze (default: 30, max: 365) |

## Product Schema

| Field | Type | Required | Validation |
|-------|------|----------|------------|
| `sku` | string | Yes | Must be unique, trimmed, uppercased |
| `productName` | string | Yes | Required, trimmed |
| `category` | string | Yes | Must be valid category (Electronics, Audio & Accessories, Computers & Laptops, Apparel, Home & Kitchen, Office Supplies, Industrial, Health & Personal Care) |
| `price` | number | Yes | Must be >= cost, non-negative |
| `cost` | number | Yes | Must be non-negative |
| `stockQuantity` | number | No | Default: 0, must be >= 0, integer |
| `reorderLevel` | number | No | Default: 20, must be >= 0, integer |

## Error Responses

### 400 Bad Request

Validation errors from the HTTP boundary.

```json
{
  "error": {
    "message": "Validation failed",
    "details": [
      { "field": "price", "message": "Selling price cannot be lower than cost." }
    ]
  }
}
```

### 404 Not Found

Product not found.

```json
{
  "error": {
    "message": "Product not found",
    "status": 404
  }
}
```

### 409 Conflict

Duplicate SKU.

```json
{
  "error": {
    "message": "A product with this SKU already exists.",
    "status": 409
  }
}
```

## Environment Variables

See `.env.example` for configuration options:
- `MONGODB_URI` - MongoDB connection string
- `PORT` - Server port (default: 5000)
- `NODE_ENV` - Development or production mode
- `CLIENT_URL` - CORS origin for production

## Scripts

```bash
npm run seed     # Seed database with 50,000 products
npm run seed:reset  # Clear and re-seed
npm run verify-db  # Verify database integrity and performance
```

## Performance

- Indexed queries supporting 50k+ SKU inventories with <500ms latency
- Optimized MongoDB aggregation pipelines for analytics

---

🤖 Generated with [Claude Code](https://claude.com/claude-code)