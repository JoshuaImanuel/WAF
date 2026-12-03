# Copilot Technical Instructions — Web Application Firewall (WAF) & SOC Console

## 1. Project Architecture & Directory Structure
This repository implements a reverse-proxy/middleware Web Application Firewall (Node.js/Express) paired with a real-time Security Operations Center (SOC) dashboard (React/Vite).

- **Root (`E:\WAF`) — Backend WAF Engine:**
  - `index.js`: Main Express server (`port 3000`), Mongoose database connection, security middlewares, JWT authentication, and Discord webhook alerting.
  - `eslint.config.js`: ESLint v9+ flat configuration for CommonJS Node.js (`ignores: ["node_modules/**", "dasbor-keamanan/**"]`).
  - `.env`: Environment secrets (`JWT_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `DISCORD_WEBHOOK_URL`, `DISCORD_USER_ID`). **Never commit or expose `.env`.**
- **Frontend (`dasbor-keamanan/`) — SOC Dashboard:**
  - `dasbor-keamanan/src/App.jsx`: Single-page SOC console (`port 5173`) built with React, Tailwind CSS v4, and `lucide-react`.

## 2. Database Schema (MongoDB / Mongoose)
Database URI: `mongodb://127.0.0.1:27017/waf_security`
Existing model `CatatanKeamanan` uses Indonesian field names—**preserve these exact field names** across backend queries and frontend components:
- `waktu` (`Date`, default: `Date.now`)
- `jenisSerangan` (`String`: `'SQL Injection'`, `'XSS'`, `'Path Traversal'`, `'Honeypot Triggered'`, `'Rate Limit Exceeded'`)
- `alamatIP` (`String`)
- `targetURL` (`String`)

## 3. Express Middleware Execution Order (`index.js`)
Any modifications to `index.js` must strictly preserve this top-down execution pipeline:
1. **Core Parsers:** `cors()` and `express.json()`.
2. **IP Blacklist Check (Upcoming):** Must execute before rate limiting and payload inspection.
3. **Rate Limiter (`wafRateLimiter`):** `express-rate-limit` (15 requests / 60s), skipping `/api/logs` and `/api/login`, logging breaches as `'Rate Limit Exceeded'` (HTTP `429`).
4. **Threat Inspection (`wafMiddleware`):** Scans decoded `req.url` for SQL Injection, XSS, and Path Traversal patterns (skips `/api/login` and `/api/logs`), logs to `CatatanKeamanan`, triggers non-blocking `sendDiscordAlert()`, and blocks with HTTP `403`.
5. **Protected & Public Routes:**
   - `POST /api/login`: Issues 8-hour JWT signed with `JWT_SECRET`.
   - `GET /wp-admin`: Honeypot endpoint logging `'Honeypot Triggered'`, sending Discord alert, and returning HTTP `401`.
   - `GET /api/logs`: Protected by `verifyToken` (`Authorization: Bearer <token>`), returns latest 100 logs sorted descending by `waktu`.

## 4. Frontend UI & Coding Standards
- **Aesthetic:** Minimalist enterprise dark theme using Tailwind CSS `zinc` palette (`bg-zinc-950`, `bg-zinc-900/50`, `border-zinc-800/80`). Avoid neon gradients or cluttered layouts.
- **State & Sync:** JWT stored in `localStorage` under key `waf_token`. Dashboard polls `/api/logs` every 5 seconds and automatically logs out on HTTP `401`/`403`.
- **Module Systems:** Backend uses CommonJS (`require`/`module.exports`); Frontend uses ES Modules (`import`/`export`).
- **Workflow Rule:** When `/plan` is invoked, inspect `ROADMAP.md` first, verify affected middlewares/schemas, and ensure `npx eslint .` passes without errors after backend changes.