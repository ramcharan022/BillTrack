# BillTrack

BillTrack is a production-oriented invoice and payment management SaaS for freelancers and small businesses. It uses React, Express, MongoDB, PDFKit, and the official Model Context Protocol SDK. BillTrack contains no AI API integration; Claude connects directly to the MCP server.

## Architecture

```mermaid
flowchart LR
  U[User] --> FE[React + Vite]
  FE --> API[Express REST API]
  API --> DB[(MongoDB)]
  C[Claude] --> MCP[Official MCP Streamable HTTP Server]
  MCP --> DB
  API --> PDF[PDFKit Invoice PDFs]
```

## Features

- JWT registration and login with tenant isolation
- Dashboard metrics and real MongoDB charts
- Client management
- Invoice creation, editing, deletion, filtering, and PDF download
- Partial and full payment recording
- Reports, overdue tracking, and status analytics
- Ten authenticated MCP tools backed by the same MongoDB records

## Local setup

Requirements: Node.js 20+, MongoDB (local or Atlas).

```bash
npm install
cp .env.example .env
npm run seed
npm run dev
```

Frontend: http://localhost:5173  
REST API: http://localhost:5000  
MCP endpoint: http://localhost:5001/mcp

Demo account:

- Email: `demo@billtrack.app`
- Password: `Demo@123` (or the `DEMO_PASSWORD` value used during seeding)

## Environment variables

Copy `.env.example` to `.env`. Set `MONGODB_URI` to MongoDB Atlas or local MongoDB, and set the same strong `JWT_SECRET` for the backend and MCP server.

Never commit real credentials.

## MCP authentication

The MCP endpoint requires an application JWT in the HTTP `Authorization: Bearer <JWT>` header. Obtain the JWT through `POST /api/auth/login` or `POST /api/auth/register`.

For Claude Desktop or Claude integrations that support remote MCP servers, add:

```json
{
  "mcpServers": {
    "billtrack": {
      "url": "https://YOUR-MCP-HOST/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_BILLTRACK_JWT"
      }
    }
  }
}
```

In Claude connectors, configure the remote URL and bearer header when supported. JWTs expire after seven days.

Claude prompts:

- “Create an invoice for Rahul Sharma from ABC Technologies for ₹50,000 for website development. Due in 15 days.”
- “List all overdue invoices.”
- “Record a payment of ₹25,000 against INV-2026-0001 by bank transfer.”
- “Show my business financial summary.”
- “Get payment summary for INV-2026-0001.”

Available MCP tools: `create_invoice`, `list_invoices`, `get_invoice`, `update_invoice`, `delete_invoice`, `record_payment`, `get_payment_summary`, `get_business_summary`, `list_overdue_invoices`, and `list_clients`.

## Deployment

For detailed Render workspace settings and Claude's Bearer API-key connector setup, see [RENDER_DEPLOYMENT_GUIDE.md](./RENDER_DEPLOYMENT_GUIDE.md) and [CLAUDE_MCP_SETUP.md](./CLAUDE_MCP_SETUP.md).

### MongoDB Atlas

1. Create a database and database user.
2. Allow the deployment provider network and copy the connection URI.

### REST API on Render

- Root: `.`
- Build: `npm ci --workspace backend --include-workspace-root`
- Start: `npm run start:backend`
- Environment: `MONGODB_URI`, `JWT_SECRET`, `NODE_ENV`, `FRONTEND_URL`, `CORS_ORIGINS`
- Health check: `/health`

### MCP server on Render

- Root: `.`
- Build: `npm ci --workspace mcp-server --include-workspace-root`
- Start: `npm run start:mcp`
- Environment: same `MONGODB_URI` and `JWT_SECRET` as the backend; Render `PORT`
- Health check: `/health`
- Public MCP URL: `https://YOUR-HOST/mcp`

### Frontend on Vercel

- Root: `frontend`
- Framework: Vite
- Build: `npm run build`
- Output: `dist`
- Environment: `VITE_API_URL=https://YOUR-API-HOST/api`

Before production, provide real HTTPS domains in `CORS_ORIGINS`, use a long random JWT secret, restrict MongoDB network access, and connect Claude only to the authenticated MCP endpoint.

## Public invoice sharing

Authenticated invoice owners can generate a cryptographically secure public link from the Invoice screen. The database stores only a SHA-256 hash of the token. Public viewers receive sanitized invoice, business and item information but do not receive internal MongoDB IDs or the client's email. The owner can revoke the link.

## Proposed business model

Proposed plans are illustrative:

- Free: ₹0/month
- Starter: ₹299/month
- Professional: ₹699/month
- Business: ₹1,499/month

Target customers are freelancers, consultants and small service businesses that need persistent client records, repeatable invoice operations, payment histories and downloadable documents. Claude alone can understand language, while BillTrack is the persistent system of record.

First-100 growth should use founder-led outreach, accounting/freelancer communities, demonstrations, referral incentives and clear templates. Hosting cost should be evaluated by Atlas, Render and Vercel usage and should be revised after actual traffic measurements.
