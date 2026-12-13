# Deployment Guide

## 1. MongoDB Atlas

1. Create a free or paid Atlas cluster.
2. Create a dedicated database user.
3. Restrict network access to Render providers or a controlled IP allowlist.
4. Copy the Atlas connection string.
5. Set database name `billtrack`.
6. Replace user credentials and database name in `MONGODB_URI`.

Use the same Atlas URI for the REST API and MCP server.

## 2. REST API on Render

Render settings:

- Repository: BillTrack root
- Root directory: `backend`
- Build: `npm install`
- Start: `npm start`
- Health check: `/health`

Environment variables:

| Name | Value |
|---|---|
| `MONGODB_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` | Long random secret, at least 32 bytes |
| `CORS_ORIGINS` | Exact Vercel frontend origin |
| `PORT` | Leave unset or let Render provide it |

## 3. MCP Server on Render

Render settings:

- Repository: BillTrack root
- Root directory: `mcp-server`
- Build: `npm install`
- Start: `npm start`
- Health check: `/health`

Environment variables:

| Name | Value |
|---|---|
| `MONGODB_URI` | Same Atlas connection string |
| `JWT_SECRET` | Exact same secret as REST API |
| `MCP_JWT_SECRET` | Optional, only if intentionally separate |
| `CORS_ORIGINS` | Claude connector/front-end origins |

Public endpoint:

```text
https://YOUR-MCP-SERVICE.onrender.com/mcp
```

## 4. Frontend on Vercel

1. Import BillTrack repository.
2. Set root directory to `frontend`.
3. Framework preset: Vite.
4. Build command: `npm run build`.
5. Output directory: `dist`.
6. Add `VITE_API_URL=https://YOUR-BILLTRACK-API.onrender.com/api`.
7. Deploy.

`frontend/vercel.json` provides SPA route rewrites.

## 5. Atlas Migration and Seed

Set Atlas `MONGODB_URI` locally or in Render, then seed a fresh database only in a dedicated demo environment:

```bash
npm run seed
```

Do not run the destructive seed script against real customer data.

## 6. Verification

Before publishing:

- `/health` works on API and MCP services.
- REST login succeeds.
- Dashboard API contains real records.
- PDF download works.
- Public invoice works.
- MCP initializes and lists tools.
- MCP create/get/update/payment operations work only for the JWT business.
- Vercel refreshes on `/app/invoices` and `/public/invoice/<token>`.

No public URL or deployment success should be recorded until these checks are observed.
