# NEXUS-EDU — Personal AI Mentor & Career Compass

**NEXUS-EDU** is a hybrid-deployed personal AI E-Learning, Adaptive SM-2 Scheduler, GitHub Auto-Grader, Public Portfolio Generator, and 1–5 Year Future-Skill Prediction System.

---

## Architecture Overview (Hybrid Deployment)

| Layer | Host | Stack | Responsibility |
| --- | --- | --- | --- |
| **Cloud Frontend & Light API** | Vercel | Next.js 15 (App Router), TypeScript, Tailwind CSS, Prisma ORM, NextAuth.js (Google single-owner whitelist) | Auth gate, SM-2 scheduler, editorial UI, public `/portfolio`, n8n hooks |
| **Database & Vector Store** | Managed PostgreSQL (Neon/Supabase) or Home Server via Tunnel | PostgreSQL 16 + `pgvector` | Relational state + 768-dim `MaterialChunk` embeddings |
| **Heavy AI & Storage Worker** | Ubuntu Home Server (Docker + Cloudflare Tunnel) | Python 3.12, FastAPI, MinIO (S3), `pymupdf`/`pypdf`, `google-genai` (`gemini-4-hydrogen`, `gemini-4-carbon`, `gemini-embedding-001`) | MinIO object storage, PDF/URL extraction, Indonesian technical synthesis, GitHub repo AST/code grading, arXiv/GitHub trend scraping |

---

## Directory Tree

```text
nexus-edu/
├── .env.example
├── .gitignore
├── docker-compose.yml
├── package.json
├── README.md
└── apps/
    ├── web/                         # Vercel Next.js App Router + Prisma
    │   ├── prisma/
    │   │   ├── schema.prisma
    │   │   └── init_pgvector.sql
    │   └── src/
    │       ├── app/
    │       │   ├── api/             # Auth, Materials, Syllabus, Submissions, Schedule, Radar, Portfolio, n8n
    │       │   ├── dashboard/       # Owner command desk
    │       │   ├── ingest/          # MinIO upload, URL scrape & pgvector search
    │       │   ├── learn/           # Indonesian Knowledge Library & AI Syllabus Forge
    │       │   ├── tasks/           # Project briefs, GitHub/Markdown Auto-Grader & Scheduler
    │       │   ├── radar/           # 1–5 Year Future-Skill Matrix & SkillGraph
    │       │   ├── portfolio/       # Public AI-verified showcase (score >= 80)
    │       │   └── login/           # Single-owner Google OAuth gate
    │       ├── components/
    │       ├── lib/                 # auth.ts, prisma.ts, worker.ts, scheduler.ts
    │       └── middleware.ts
    └── worker/                      # Ubuntu Home Server FastAPI + MinIO Worker
        ├── Dockerfile
        ├── requirements.txt
        └── app/
            ├── main.py
            ├── config.py
            ├── db.py
            ├── schemas.py
            ├── security.py
            └── services/
                ├── gemini_client.py
                ├── minio_client.py
                ├── ingestion.py
                ├── mentor.py
                ├── github_grader.py
                └── radar.py
```

---

## 1. Environment Configuration

Copy `.env.example` to `.env` at the repository root (and configure matching variables in Vercel Project Settings and `apps/web/.env`):

```bash
cp .env.example .env
```

Generate strong secrets:

```bash
openssl rand -base64 32   # NEXTAUTH_SECRET
openssl rand -hex 32      # WORKER_API_SECRET
openssl rand -hex 32      # N8N_WEBHOOK_SECRET
```

Set `ALLOWED_OWNER_EMAIL` to your exact Google email address. Every private route (`/dashboard`, `/ingest`, `/learn`, `/tasks`, `/radar`, and `/api/*` except `/api/auth`, `/api/portfolio`, and `/api/n8n`) rejects all other emails.

---

## 2. Database Setup (`PostgreSQL + pgvector` & Prisma)

Enable `pgvector` and push the schema from `apps/web`:

```bash
cd apps/web
npm install
npx prisma generate
npx prisma db push
```

Then apply the HNSW cosine index for fast semantic retrieval:

```bash
psql "$DATABASE_URL" -f prisma/init_pgvector.sql
```

*(If running PostgreSQL locally on the Ubuntu home server for dev/self-hosted DB, start it with `docker compose --profile local-db up -d postgres`.)*

---

## 3. Home Server Worker & MinIO Setup (Ubuntu + Docker)

Start **MinIO**, automatic bucket provisioning (`minio-init`), and the **FastAPI Worker**:

```bash
docker compose up -d --build
```

Verify health:

```bash
curl http://localhost:8000/health
# Expected: {"status":"ok","service":"nexus-edu-worker","minio_ready":true}
```

MinIO Console runs on `http://<ubuntu-lan-ip>:9001`.

---

## 4. Exposing the Ubuntu Worker Safely to Vercel via Cloudflare Tunnel

Never open port `8000` or `9000` directly on your router firewall. Use **Cloudflare Tunnel (`cloudflared`)** with Zero-Trust HTTPS + `X-Worker-Secret` verification:

### Option A — Docker Sidecar (Recommended)
1. In **Cloudflare Zero Trust → Networks → Tunnels**, create a tunnel (e.g., `nexus-home-worker`) and copy the tunnel token.
2. Add a Public Hostname route:
   - **Subdomain / Domain:** `worker.yourdomain.com`
   - **Service Type:** `HTTP`
   - **URL:** `worker:8000` *(Docker internal network hostname)*
3. Set `CLOUDFLARE_TUNNEL_TOKEN=...` in `.env` and start with the `tunnel` profile:
   ```bash
   docker compose --profile tunnel up -d
   ```

### Option B — Native `cloudflared` on Ubuntu
```bash
cloudflared tunnel create nexus-home-worker
```
Configure `~/.cloudflared/config.yml`:
```yaml
tunnel: <TUNNEL_UUID>
credentials-file: /root/.cloudflared/<TUNNEL_UUID>.json

ingress:
  - hostname: worker.yourdomain.com
    service: http://localhost:8000
  - service: http_status:404
```
Run `cloudflared tunnel route dns nexus-home-worker worker.yourdomain.com` and install as a systemd service (`sudo cloudflared service install`).

In **Vercel Environment Variables**, set:
- `WORKER_BASE_URL=https://worker.yourdomain.com`
- `WORKER_API_SECRET=<same 64-char hex secret as Ubuntu .env>`

---

## 5. Weekly Skill Radar Cron & n8n Task Sync

### Weekly Future-Skill Radar Cron (Ubuntu Crontab)
Run every Sunday at `06:00 WIB` to scrape `arXiv cs.AI`/`cs.SE` & GitHub Trending:

```cron
0 6 * * 0 curl -s -X POST https://worker.yourdomain.com/worker/predict-skills -H "Content-Type: application/json" -H "X-Worker-Secret: $WORKER_API_SECRET" -d '{"inject_top_n": 3}' >/dev/null 2>&1
```

### n8n Integration (Google Tasks / Calendar / WhatsApp / Telegram)
- **Push mode:** Set `N8N_WEBHOOK_URL` in `.env` (or inside `/tasks#scheduler`) and click **Sync n8n** on the dashboard.
- **Pull mode:** Configure an n8n Schedule node every morning to call:
  `GET https://your-vercel-app.vercel.app/api/n8n/daily-tasks`
  with header `Authorization: Bearer <N8N_WEBHOOK_SECRET>`.
