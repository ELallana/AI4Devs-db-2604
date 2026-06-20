# AGENTS.md

## Project: LTI - Talent Tracking System

Full-stack TypeScript application: React frontend + Express backend + Prisma ORM + PostgreSQL.

## Architecture

**Monorepo structure** with two independent packages:
- `backend/`: Express API (TypeScript, Prisma)
- `frontend/`: React SPA (Create React App, TypeScript)
- Root `package.json` only for shared dev dependencies (Jest, ts-jest)

**Backend layers** (DDD-inspired):
- `domain/models/`: Business entities
- `application/services/`: Business logic and validation
- `presentation/controllers/`: HTTP handlers
- `routes/`: Express route definitions
- Entry point: `backend/src/index.ts`

**Database**: PostgreSQL via Docker, managed by Prisma. Schema: `backend/prisma/schema.prisma`

## Critical Setup Order

**First time setup requires this exact sequence:**

```bash
# 1. Start PostgreSQL
docker-compose up -d

# 2. Install dependencies
cd backend && npm install
cd ../frontend && npm install

# 3. Run Prisma migrations (MUST be before backend build)
cd backend
npx prisma migrate dev

# 4. Build and start backend
npm run build
npm start

# 5. Start frontend (separate terminal)
cd frontend
npm start
```

**Prisma must run before backend build** or Prisma Client won't be generated.

## Daily Development

Backend (choose one):
```bash
cd backend
npm run dev          # Hot reload with ts-node-dev
npm run build        # Compile to dist/
npm start            # Run compiled dist/index.js
```

Frontend:
```bash
cd frontend
npm start            # Dev server with hot reload
npm run build        # Production build
```

## Database Management

**Environment**: `.env` at repo root contains DB credentials (already committed). Docker Compose uses these vars.

**Prisma workflow**:
```bash
cd backend

# After schema changes:
npx prisma migrate dev          # Create and apply migration

# Regenerate client after schema edits:
npx prisma generate

# View data:
npx prisma studio
```

**Schema location**: `backend/prisma/schema.prisma`  
**Generated client**: `@prisma/client` (imported in code)

**Important**: The root `package.json` sets `"prisma": { "schema": "backend/prisma/schema.prisma" }` so Prisma commands work from repo root, but **always run from `backend/` directory** to avoid confusion.

## Testing

Backend tests use Jest + ts-jest:
```bash
cd backend
npm test             # Runs all *.test.ts files
```

Frontend has Jest configured but uses a custom config:
```bash
cd frontend
npm test             # Uses jest.config.js (not react-scripts test)
```

**Test files**: Co-located with source (e.g., `candidateService.test.ts` next to `candidateService.ts`)

## API Details

**Backend port**: `3010` (hardcoded in `backend/src/index.ts:50`)  
**Frontend port**: `3000` (Create React App default)  
**CORS**: Backend allows `http://localhost:3000` only

**Main endpoint**:
```
POST http://localhost:3010/candidates
POST http://localhost:3010/upload
```

Example candidate payload in README.md:123-153

## Code Quality

Backend has ESLint + Prettier:
- Config: `backend/.eslintrc.js` (extends `plugin:prettier/recommended`)
- No pre-commit hooks configured
- No CI/CD workflows

Frontend uses Create React App defaults (eslintConfig in `package.json`)

## Common Gotchas

1. **Don't skip Prisma migrations**: If you modify `schema.prisma`, run `npx prisma migrate dev` before building backend
2. **Environment variables**: `.env` at repo root (not in `backend/.env` which is gitignored) - Docker Compose reads from root
3. **Database URL quirk**: README mentions if env var doesn't work, hardcode `DATABASE_URL` in `schema.prisma` url field
4. **Build artifacts**: Both `dist/` and `build/` are gitignored but `backend/dist/` currently exists (should be rebuilt on setup)
5. **Middleware order matters**: In `backend/src/index.ts`, Prisma attachment happens before routes (line 28-31)
6. **Frontend components are `.js` not `.tsx`**: Despite TypeScript setup, components in `frontend/src/components/` are JavaScript files

## File Upload

Backend has file upload service (`application/services/fileUploadService.ts`) using Multer.  
Uploaded files likely stored in `uploads/` (check service implementation for path).

## When Modifying Database Schema

1. Edit `backend/prisma/schema.prisma`
2. Run `npx prisma migrate dev` from `backend/`
3. Rebuild backend: `npm run build`
4. Restart backend server

## Quick Verification

After setup, verify everything works:
```bash
# Backend health check:
curl http://localhost:3010
# Should return: "Hola LTI!"

# Database is up:
docker ps | grep postgres
```

## Models

Main entities (see `schema.prisma`):
- `Candidate`: firstName, lastName, email (unique), phone, address
- `Education`: institution, title, dates (linked to Candidate)
- `WorkExperience`: company, position, description, dates (linked to Candidate)
- `Resume`: filePath, fileType, uploadDate (linked to Candidate)

All use auto-incrementing integer IDs.
