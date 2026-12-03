# Project Roadmap — WAF & Security Command Center

## Phase 1: Core WAF Engine & Telemetry Storage (Completed)
- [x] Express.js HTTP server and MongoDB (`waf_security`) integration via Mongoose (`CatatanKeamanan` model).
- [x] Regex-based payload inspection middleware for **SQL Injection**, **XSS**, and **Path Traversal** (HTTP `403`).
- [x] Deception endpoint (`/wp-admin`) functioning as a **Honeypot Trap** (HTTP `401`).

## Phase 2: SOC Monitoring Dashboard (Completed)
- [x] React + Vite + Tailwind CSS v4 dashboard (`dasbor-keamanan`) with minimalist `zinc` enterprise styling.
- [x] Summary telemetry cards (Total Threats Blocked, Top Attack Vector, Latest Incident).
- [x] Real-time polling (`5s` interval) with color-coded threat badges and chronological sorting (`Terbaru` / `Terlama`).

## Phase 3: Security Hardening, Alerting & CI/CD (Completed)
- [x] **Rate Limiting:** `express-rate-limit` integration (`15 req/min`) with MongoDB logging (`Rate Limit Exceeded`) and HTTP `429` mitigation.
- [x] **CI/CD Linting:** ESLint flat config (`eslint.config.js`) for automated GitHub Actions verification.
- [x] **JWT Authentication:** `POST /api/login` endpoint, `verifyToken` middleware protecting `/api/logs`, and React login gate (`WAF Console Access`).
- [x] **Real-Time Alerting:** Discord Webhook integration with Rich Embeds and automatic `<@DISCORD_USER_ID>` mention for critical threats.

## Phase 4: Active Response & Forensics (In Progress / Next Up)
- [x] **IP Blocking / Blacklist System:**
  - Create Mongoose model `BlockedIP` (`alamatIP`, `alasan`, `waktuBlokir`, `aktif`).
  - Add top-level middleware in `index.js` to reject blacklisted IPs immediately with HTTP `403`.
  - Add protected endpoints (`GET /api/blocked-ips`, `POST /api/blocked-ips`, `DELETE /api/blocked-ips/:id`) and UI controls in the dashboard to block/unblock attacker IPs directly from the event log table.
- [x] **Forensic Log Export:**
  - Add export buttons (`CSV` and `JSON`) on the dashboard log header to download filtered/sorted security telemetry.
- [x] **Dynamic Detection Rules:**
  - Store custom regex signatures in MongoDB (`AturanDeteksi` model) so admins can add, toggle, or delete WAF rules via the dashboard without restarting the Node.js server.

## Phase 5: Containerization & Production Deployment (Completed)
- [x] Create `Dockerfile` for backend (`E:\WAF`) and frontend (`dasbor-keamanan`).
- [x] Create `docker-compose.yml` orchestrating WAF backend, React dashboard (Nginx), and MongoDB.
- [x] Finalize `README.md` with complete architecture diagrams, `.env` setup guide, and Docker deployment instructions.