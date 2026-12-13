# BillTrack Audit Report

Audit date: 2026-12-13

## Features Already Working

- React/Vite frontend with landing, authentication, dashboard, clients, invoices, payments and reports.
- JWT registration and login.
- Password hashing with bcrypt.
- Business-scoped MongoDB models and APIs.
- Dashboard data, invoice filtering, client CRUD and payment recording.
- PDFKit invoice generation.
- Official MCP SDK Streamable HTTP server.
- Ten database-backed MCP tools.
- MongoDB Community local deployment.
- Demo seed script and four sample invoice states.

## Features Partially Implemented

- MCP authentication is implemented as a BillTrack JWT Bearer credential and is suitable for Claude's API-key/Bearer custom connector mode. OAuth login was not needed for a fixed API-key credential, but individual or multi-user OAuth should be considered for public production use.
- MCP tool update has been expanded to support item description, quantity, unit price and a requested total amount.
- Public sharing is implemented; browser end-to-end verification remains pending.
- Render and Vercel deployment files exist, but no external deployment has been performed.

## Features Missing Before External Deployment

- MongoDB Atlas cluster and production credentials.
- Public HTTPS API and MCP URLs.
- Claude custom connector configuration test.
- Automated MCP scenario test and two-user isolation test.
- Production OAuth or per-user MCP token issuance, if a public hosted service is intended to support unlimited individual users.

## Security Issues Addressed

- Added authentication rate limiting.
- Added MCP request rate limiting.
- JWT uses a required environment secret.
- MongoDB URI and JWT secrets are excluded from source through `.gitignore`.
- Public links store a SHA-256 token hash, not the raw token.
- Public responses omit email, internal IDs and unrelated client fields.
- Revoked public links are rejected.
- MCP and REST operations retain business ownership filters.
- Public PDF route validates a share token before database access.

## Remaining Security Work

- Replace local development secrets before production.
- Add Helmet or equivalent security headers.
- Restrict Atlas network access.
- Prefer short-lived and refreshable user credentials for public OAuth mode.
- Add automated cross-business tests.
- Add CSRF controls where cookie auth is introduced; current authentication uses Bearer tokens.

## Deployment Problems Found and Prepared

- No public deployment URLs existed.
- No production environment file was committed.
- No Vercel SPA rewrite existed; added `frontend/vercel.json`.
- No Render blueprint existed; added `render.yaml`.
- Local development secret and MongoDB URI are not production secrets.
- MCP and API must receive the same JWT secret.
- CORS must contain the exact Vercel origin.

## MCP Connectivity Findings

Official Claude documentation confirms remote MCP custom connectors can use HTTPS and supports OAuth, API key, or no-sign-in modes. For BillTrack, Bearer/JWT API-key mode is compatible and preserving tenant isolation requires JWT validation against BillTrack's User and Business records.

No public MCP URL or Claude account was available for live testing, so Claude invocation is not marked passed.
