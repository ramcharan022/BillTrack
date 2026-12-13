# Render Deployment Guide

This repository is an npm-workspaces monorepo. The Render blueprint deploys two separate Node web services from the repository root.

## Prerequisites

- Push the current repository to GitHub.
- Create a MongoDB Atlas database and a dedicated database user.
- Allow Render to reach the Atlas cluster using the narrowest practical Atlas Network Access rule.
- Set the Atlas database name to `billtrack` in the connection URI.
- Do not commit `.env` files or put production credentials in GitHub.

The API and MCP service must use the exact same `MONGODB_URI` and `JWT_SECRET`. This is necessary because both read and write the same Mongoose collections and MCP verifies the JWT issued by the API.

## Connect GitHub to Render

1. Sign in to Render and choose **New + → Blueprint**.
2. Connect the GitHub account and authorize the BillTrack repository.
3. Select the repository and branch.
4. Render reads the root `render.yaml` and proposes two web services:
   - `billtrack-backend`
   - `billtrack-mcp-server`
5. Review the services before confirming. The blueprint does not deploy the Vercel frontend.

Alternatively, create each service manually using the settings below.

## Backend web service

| Setting | Value |
|---|---|
| Name | `billtrack-backend` |
| Root directory | `.` (repository root; required for npm workspaces) |
| Runtime | Node |
| Build command | `npm ci --workspace backend --include-workspace-root` |
| Start command | `npm run start:backend` |
| Health check path | `/health` |

Render supplies `PORT`. The server binds to `0.0.0.0`.

## MCP web service

| Setting | Value |
|---|---|
| Name | `billtrack-mcp-server` |
| Root directory | `.` (repository root; required for npm workspaces) |
| Runtime | Node |
| Build command | `npm ci --workspace mcp-server --include-workspace-root` |
| Start command | `npm run start:mcp` |
| Health check path | `/health` |

Render supplies `PORT`; `MCP_PORT` is an optional local-development override and should not be set on Render. The public MCP URL will have the form `https://<service-name>.onrender.com/mcp`; the actual URL is assigned by Render after service creation.

## Environment variables

### Backend

| Variable | Required | Value |
|---|---:|---|
| `MONGODB_URI` | Yes | MongoDB Atlas connection URI, including `billtrack` database |
| `JWT_SECRET` | Yes | Long, random secret; Render blueprint can generate it |
| `NODE_ENV` | Yes | `production` |
| `PORT` | Render-managed | Do not hardcode; Render provides it |
| `FRONTEND_URL` | Yes | Exact deployed frontend origin, such as `https://billtrack.example.com` |
| `CORS_ORIGINS` | Optional | Comma-separated additional allowed origins; may be set to same frontend origin |

### MCP server

| Variable | Required | Value |
|---|---:|---|
| `MONGODB_URI` | Yes | Exactly the same Atlas URI as the backend |
| `JWT_SECRET` | Yes | Exactly the same value as the backend |
| `NODE_ENV` | Yes | `production` |
| `PORT` | Render-managed | Do not hardcode; used when `MCP_PORT` is not set |
| `FRONTEND_URL` | Optional | Allowed browser origin if a browser MCP client is used |
| `CORS_ORIGINS` | Optional | Comma-separated additional browser origins |
| `BACKEND_URL` | No | Not used; MCP accesses MongoDB directly |

Add secrets through Render's Environment settings only. When using the Blueprint, the MCP service references the backend's generated `JWT_SECRET`; verify the reference resolves to the same value.

## Claude authentication compatibility

The MCP service accepts a BillTrack JWT in `Authorization: Bearer <JWT>`. Claude's custom remote MCP connector supports an **API key** sign-in method and can send it as **Authorization: Bearer**. Configure the connector with the BillTrack `/mcp` URL, choose API key, choose Bearer authorization, and paste a JWT obtained from the BillTrack login API.

BillTrack currently issues a JWT valid for seven days. It does not implement OAuth or refresh tokens, so this is appropriate for a controlled evaluation/demo but requires replacing the connector credential when the JWT expires. For a public multi-user product, implement OAuth authorization and refresh-token support before broad rollout; do not share one user's JWT across customers.

Claude documentation: [Custom connectors using remote MCP](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp).

## Deploy and verify

1. Deploy the backend first and wait for its Render health check to pass.
2. Confirm the MCP service has the resolved shared `JWT_SECRET` and same Atlas URI.
3. Deploy the MCP service.
4. Deploy the frontend to Vercel, setting `VITE_API_URL` to `https://<backend>.onrender.com/api`.
5. Update backend `FRONTEND_URL` and `CORS_ORIGINS` to the final Vercel custom or generated domain, then redeploy.
6. Check:

```text
https://<backend>.onrender.com/health
https://<mcp-service>.onrender.com/health
https://<mcp-service>.onrender.com/mcp
```

The `/mcp` URL is an MCP protocol endpoint; opening it as a normal browser page is not a valid test. Test with an MCP client using a JWT, or use the official initialize request described in `CLAUDE_MCP_SETUP.md`.

7. Log in using an evaluation account and verify real dashboard records and PDF downloads.
8. Add the MCP URL to Claude as a custom connector, configure Bearer API-key sign-in with that user's JWT, and verify tools are listed.
9. Run a harmless `list_invoices` or `get_business_summary` tool call before testing invoice creation.

Do not run `npm run seed` against a production/customer database. The seed script clears collections before inserting demo data and is only for a dedicated empty demo database.

## Troubleshooting

- **Render build cannot find a lockfile/workspace:** confirm Root Directory is `.` and build command uses the root `package-lock.json`.
- **API/MCP fail startup:** check required `MONGODB_URI` and `JWT_SECRET` values; logs intentionally avoid printing database URI details.
- **Atlas server selection timeout:** verify Atlas Network Access, database user, password URL-encoding, cluster state, and database URI.
- **MCP JWT rejected:** ensure backend and MCP `JWT_SECRET` values match exactly and the token has not expired.
- **CORS blocked:** set backend `FRONTEND_URL` to the exact HTTPS origin; list additional origins in `CORS_ORIGINS`.
- **Service not healthy:** inspect Render logs and confirm `/health` responds with HTTP 200.
- **Tools unavailable in Claude:** use the HTTPS `/mcp` URL, select API key authentication with Bearer, refresh connector tools, and inspect MCP service logs.
- **Claude cannot connect from local test:** localhost is not internet accessible; test the deployed HTTPS endpoint from Claude.

## Commands from repository root

```bash
npm run build:backend
npm run build:mcp
npm run build
npm run start:backend
npm run start:mcp
```
