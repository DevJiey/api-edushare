# EduShare Backend API (PERN + Prisma + PostgreSQL)

RESTful API backend for **EduShare: BSIT Peer-Reviewed Learning Repository** (Bestlink College of the Philippines — TEC101).

## Tech Stack
- **Runtime & Framework:** Node.js, Express.js
- **Database & ORM:** PostgreSQL (3NF schema), Prisma ORM v6
- **Security & Auth:** JWT (`jsonwebtoken`), `bcryptjs`, Role-Based Access Control (`student`, `instructor`, `admin`), `requireActive` verification gate
- **File Uploads:** `multer` (5 MB enrollment/ID proofs in `uploads/proofs/`, 15 MB PDF/DOCX/ZIP study materials in `uploads/resources/`)

## Project Structure
```text
edushare-backend/
├── prisma/
│   ├── schema.prisma      # 3NF PostgreSQL schema (7 tables + enums)
│   ├── seed.js            # Seeds 22 subjects, 20 tags, 4 RBAC accounts, 18 PDF reviewers
│   ├── pdfGenerator.js    # Styled multi-page PDF 1.4 study guide generator
│   └── reviewerData.js    # Full BSIT curriculum study content for pre-seeded PDFs
├── src/
│   ├── config/prisma.js   # Prisma client singleton
│   ├── controllers/       # auth, resources, admin controllers
│   ├── middleware/        # JWT auth, requireActive, RBAC, multer upload validation
│   ├── routes/            # /api/auth, /api/resources, /api/subjects, /api/tags, /api/admin
│   ├── app.js             # Express app configuration & error handling
│   └── server.js          # HTTP server entrypoint
├── uploads/               # Local structured uploads (gitignored)
├── .env.example           # Environment variable template
└── package.json
```

## Quick Start
```bash
npm install
cp .env.example .env
# Update DATABASE_URL and JWT_SECRET inside .env
npx prisma migrate dev --name init_edushare_3nf
npm run db:seed
npm run dev
```

## Available Scripts
- `npm run dev` — Start development server with `nodemon` (`http://localhost:5000`)
- `npm start` — Start production Node server
- `npm run db:generate` — Generate Prisma Client
- `npm run db:migrate` — Run Prisma schema migrations
- `npm run db:seed` — Seed BCP BSIT subjects, tags, default accounts, and 18 styled PDF reviewers

## Environment Variables (`.env`)
```env
PORT=5000
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/edushare?schema=public"
JWT_SECRET="your-random-secret-key"
JWT_EXPIRES_IN="7d"
CLIENT_URL="http://localhost:5173"
```
*(Note: If your PostgreSQL password contains special characters like `#` or `@`, URL-encode them as `%23` or `%40` in `DATABASE_URL`.)*
