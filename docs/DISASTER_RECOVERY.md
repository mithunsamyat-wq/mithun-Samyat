# OlymGate & OMNARIS AI — Infrastructure Independence & Disaster Recovery Runbook

## 1. Honest Architecture & Dependency Boundary

### Owned & Portable (100% Independent of Any AI Provider)
- **Frontend SPA + PWA**: React 19 + TypeScript + Vite (`src/`, `public/`, `dist/`)
- **Backend Server & Control Plane**: Express 4 + WebSockets (`server.ts`, `src/server/*`)
- **Application Database**: PostgreSQL via Drizzle ORM (`src/db/schema.ts` — 30 tables covering users, memories, portfolios, projects, mentors, launchpad, NEXUS, marketplace, missions, virtual labs)
- **Deterministic Engines & Core Rules**: OMNARIS personality rules, founder knowledge archive, deterministic math engine (`omnarisV2Math.ts`), OlymGate application-control router (`olymgateControlEngine.ts`), live RSS news parser (`liveNewsEngine.ts`), and local offline AI fallback (`localOfflineAiEngine.ts`).

### External Services Currently Required for Full Cloud Capabilities
- **Google Gemini API (`GEMINI_API_KEY`)**: Primary LLM reasoning, real-time Live Voice (`/ws/live`), expressive TTS (`Kore`), and audio transcription.
- **Firebase Auth + Cloud Firestore**: Sign-in authentication and collaborative study-room/flashcard sync.
- **PostgreSQL / Cloud SQL (`SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`)**: Primary relational persistence.
- **Optional Secondary AI Providers** (configurable via environment variables without rewriting app code):
  - `OPENAI_API_KEY` (OpenAI GPT-4o / GPT-4o-mini)
  - `ANTHROPIC_API_KEY` (Anthropic Claude)
  - `PERPLEXITY_API_KEY` (Perplexity web-grounded LLM)
  - `SARVAM_API_KEY` (Indian language LLM)
  - `LOCAL_LLM_BASE_URL` / `CUSTOM_LLM_BASE_URL` + `CUSTOM_LLM_MODEL` (Self-hosted Ollama / vLLM / LM Studio)

---

## 2. Health Monitoring & Circuit Breakers
- Inspect real-time provider status, TTS latency/cooldowns, database health, and circuit-breaker states via:
  ```
  GET /api/health/reliability
  ```
- No API keys or secrets are ever returned in health responses.
- When a provider hits consecutive failures or `429 RESOURCE_EXHAUSTED`, its circuit breaker cools down automatically and routes requests to the next healthy model/provider while keeping OMNARIS's locked female voice (`Kore`) consistent.

---

## 3. Database & User Data Backup Procedures

### A. Per-User Portable JSON Export (Independent of Gemini)
- Authenticated users can export their owned records (profile, AI memories, portfolio entries, projects, connections, and voice profiles):
  ```
  GET /api/account/backup
  ```
- Verify backup integrity before restoring:
  ```
  POST /api/account/backup/verify
  ```

### B. Full PostgreSQL Database Backup & Restore
```bash
# Daily logical backup (run from secure admin host)
pg_dump "$DATABASE_URL" --format=custom --file="olymgate_$(date +%Y%m%d).dump"

# Verify backup archive
pg_restore --list "olymgate_$(date +%Y%m%d).dump" | head -n 30

# Restore to a fresh PostgreSQL instance (AWS RDS, Neon, Cloud SQL, or self-hosted)
pg_restore --clean --if-exists --dbname="$NEW_DATABASE_URL" "olymgate_$(date +%Y%m%d).dump"
```

---

## 4. Recovery & Failover Scenarios

1. **Gemini API Quota / Outage**:
   - Text chat automatically fails over down the configured provider chain (`OpenAI` → `Anthropic` → `Perplexity` → `Sarvam` → `LOCAL_LLM_BASE_URL` / offline mode).
   - TTS automatically cools down `gemini-3.8-flash-tts` on `429` for 55 seconds and serves from `gemini-3.8-flash-lite-tts` + 160-entry server cache without changing the locked `Kore` female voice.
2. **API Key Rotation**:
   - Rotate keys in your deployment secret manager (Settings → Secrets / Cloud Run env vars), then restart the server process. Never commit keys to git or `.env.example`.
3. **Server Restart / Container Replacement**:
   - PostgreSQL + Firestore hold durable records; `.olymgate-data/voice-profiles.json` and `.olymgate-data/control-audit-log.json` preserve local voice profiles and control audit history across restarts.
4. **Cloud Migration**:
   - Provision any Node 20+ host + PostgreSQL database, copy `.env` secrets, restore the latest `pg_dump`, run `npm install && npm run build && npm start`.
