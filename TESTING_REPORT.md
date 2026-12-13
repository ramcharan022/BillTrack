# Testing Report

Test date: 2026-12-13

## Executed Local Tests

| Test | Expected | Actual | Result |
|---|---|---|---|
| Frontend production build | Vite build succeeds | Build succeeded | PASS |
| Backend syntax | JavaScript parses | Syntax check succeeded | PASS |
| MCP syntax | JavaScript parses | Syntax check succeeded | PASS |
| MongoDB service | Local server accepts connections | TCP 27017 succeeded | PASS |
| Demo seed | Demo records created | Seed completed; demo credentials created | PASS |
| REST health | Returns service status | `{"status":"ok","service":"billtrack-api"}` | PASS |
| MCP health | Returns service status | `{"status":"ok","service":"billtrack-mcp"}` | PASS |
| Frontend HTTP | Root page responds | HTTP 200 | PASS |
| Demo login | JWT and business returned | JWT and demo business returned | PASS |
| Dashboard authorization | Dashboard returns MongoDB statistics | Stats returned successfully | PASS |
| MCP initialization | Server returns protocol and tools capability | Initialization response received | PASS |
| Public invoice sharing | Secure route and PDF endpoints | Generation, public access and revocation passed against local API | PASS |
| Cross-business invoice access | Unauthorized business blocked | MCP returned `Invoice not found` for an invoice outside the test business | PASS |
| MCP create/update/payment scenarios | Real database records update correctly | Create, ₹55,000 update, ₹20,000 partial payment, ₹35,000 completion, summary and delete passed | PASS |
| Claude remote UI | Claude connector accepts and invokes tools | Not executed: no public HTTPS MCP URL or Claude connector access | NOT EXECUTED |
| Vercel/Render deployment | Services publicly accessible | Not executed: credentials/hosting unavailable | NOT EXECUTED |

## Remaining Critical External Checks

1. Deploy MCP and API over HTTPS.
2. Confirm the actual Claude account exposes remote MCP Bearer headers or an OAuth/connector gateway.
3. Execute create, update, partial payment, completion, summary, overdue, and delete tool calls.
4. Verify public-link creation and revocation in the browser.
5. Deploy frontend and test refresh routing.
6. Run cross-business authorization tests with two registered users.
