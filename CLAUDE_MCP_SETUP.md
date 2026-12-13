# Claude MCP Setup

BillTrack exposes the official Model Context Protocol server at `/mcp` using Streamable HTTP.

## Requirements

- A public HTTPS MCP service URL after deployment
- A BillTrack JWT
- A Claude plan or connector interface that supports remote MCP servers
- The MCP service must share `JWT_SECRET` with the BillTrack REST API
- `MONGODB_URI` must point to the same MongoDB database used by BillTrack

BillTrack does not use an Anthropic or OpenAI API. Claude performs language understanding through its own subscription; BillTrack executes database operations.

## Authentication

The server accepts:

```http
Authorization: Bearer <BILLTRACK_JWT>
Accept: application/json, text/event-stream
```

Obtain a JWT by logging in through the BillTrack API:

```bash
curl -X POST https://YOUR-API-DOMAIN/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@billtrack.app","password":"PROVIDED-SEPARATELY"}'
```

The current Bearer JWT implementation is compatible with Claude's **API key** sign-in mode: add the connector URL, choose API key, set “Send as” to **Authorization: Bearer**, then enter the BillTrack JWT. Claude supports this method for remote MCP custom connectors (see [Anthropic's setup guide](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp)).

Obtain the JWT by logging in as the BillTrack user whose business Claude should access. JWTs expire after seven days, so refresh the JWT and update the connector credential when it expires. BillTrack does not currently implement OAuth or refresh tokens; for broad multi-user production access, implement OAuth authorization and token refresh rather than sharing a static user's JWT.

## Remote MCP URL

After deployment:

```text
https://YOUR-MCP-SERVICE.onrender.com/mcp
```

This repository does not contain or claim a public URL.

## Configure Claude

1. Open Claude settings or connectors.
2. Add a custom/remote MCP connector.
3. Enter the deployed `/mcp` URL.
4. Choose API key sign-in, set “Send as” to “Authorization: Bearer”, and enter that user's BillTrack JWT.
5. Save and refresh the connector.
6. Confirm BillTrack tools are visible.

Exact Claude menu names may change; follow the configuration UI in the Claude account used for submission.

## Test Initialization

```bash
curl -X POST https://YOUR-MCP-SERVICE.onrender.com/mcp \
  -H "Authorization: Bearer <JWT>" \
  -H "Accept: application/json, text/event-stream" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"billtrack-test","version":"1.0"}}}'
```

A successful response contains BillTrack server information and tools capability.

## Available Tools

- `create_invoice`
- `list_invoices`
- `get_invoice`
- `update_invoice`
- `delete_invoice`
- `record_payment`
- `get_payment_summary`
- `get_business_summary`
- `list_overdue_invoices`
- `list_clients`

All tools filter records by the JWT user's business.

## Example Prompts

- Create an invoice for Rahul Sharma from ABC Technologies for website development worth ₹50,000, due in 15 days.
- Update the Rahul Sharma invoice amount to ₹55,000.
- Record a partial payment of ₹20,000 for Rahul Sharma's invoice.
- Record the remaining ₹35,000 payment.
- Show total invoiced, collected and outstanding amounts.
- List overdue invoices.
- Delete invoice INV-2026-0001 after confirmation.

## Troubleshooting

- `401 Authentication required`: check the Bearer JWT and expiration.
- `Not Acceptable`: the MCP client must accept `application/json` and `text/event-stream`.
- Tools not visible: confirm the connector URL includes `/mcp`, refresh tools, and verify `/health`.
- Empty or wrong data: confirm the JWT belongs to the intended business and MCP and REST `MONGODB_URI` values match.
- CORS in browser clients: set `CORS_ORIGINS` to the frontend origin.
- Public deployment: HTTPS is required; HTTP-only local MCP is only for development.
