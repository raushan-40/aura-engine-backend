# Aura Engine Backend (Track B)

## Project Identity & NDA Rules
- **Code Name**: `Aura Engine` (Must be used strictly across all filenames, code, comments, seed data, README/docs, and logs. Never mention any real client name, company name, or proprietary details).
- **Stack**: Node.js (ESM with `"type": "module"`), Express, MongoDB + Mongoose (v8+ modern syntax, no deprecated options like `useNewUrlParser`).
- **Cross-Platform**: Windows PowerShell and Bash compatible commands.

## Folder Layout
- `src/config`: Configuration files (`db.js`)
- `src/models`: Mongoose schemas and models (`Product.js`)
- `src/controllers`: Request handlers (Phase 2+)
- `src/routes`: API route definitions (Phase 2+)
- `src/middleware`: Custom middleware including Zod/Joi validation (Phase 4)
- `src/scripts`: Standalone utility and seeding scripts (`seed.js`, `verifyDb.js`)

## Domain Fields & Business Rules
- **Fields**: `sku`, `productName`, `category`, `price`, `cost`, `stockQuantity`, `reorderLevel`, `lastUpdated`.
- **Invariants**: 
  - `price >= cost`
  - `stockQuantity >= 0`
- **Validation**: Enforced at Mongoose schema level (`price >= cost`) and at HTTP boundary via Zod/Joi middleware returning `400 Bad Request` on violations.

## Performance Targets
- Indexed queries supporting 50k+ SKU inventories with `<500ms` latency.
- Optimized MongoDB aggregation pipelines for inventory reporting and low-stock analysis.
