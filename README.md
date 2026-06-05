# RecruitFlow

> Open-source AI-powered recruitment management system — multi-company, Docker-first, Claude AI screening

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Docker](https://img.shields.io/badge/docker-ready-2496ED?logo=docker)
![Node](https://img.shields.io/badge/node-20-339933?logo=node.js)
![PostgreSQL](https://img.shields.io/badge/postgresql-15-4169E1?logo=postgresql)
![AI](https://img.shields.io/badge/AI-Claude%20by%20Anthropic-orange)

---

## What is RecruitFlow?

RecruitFlow is a self-hosted recruitment management system designed for companies that receive CVs via email and want to manage the full hiring pipeline — from CV intake to offer letter — in one place.

**Key features:**

- **Multi-company** — One installation, multiple isolated companies (like Manager.io). Each company gets its own database.
- **AI CV Screening** — Claude AI reads every CV, scores 0–100 against job requirements, flags strengths and gaps. HR reviews in seconds instead of hours.
- **Email-driven intake** — Connects to your shared jobs mailbox via Power Automate. CVs arrive → auto-parsed → AI screened → HR notified in Teams.
- **Full recruitment pipeline** — Applied → Screening → Interview → Offer → Hired with kanban board, stage tracking, interview scheduling, and offer letters.
- **Docker-first** — One command to run everything. No manual installs.
- **Microsoft-friendly** — Designed for Outlook, Teams, and Power Automate.

---

## Quick Start

**Prerequisites:** [Docker Desktop](https://docker.com/products/docker-desktop) installed and running.

```bash
# 1. Clone
git clone https://github.com/devWorldDivey/recruitflow.git
cd recruitflow

# 2. Configure
cp .env.example .env
# Edit .env with your company name and API keys (see Configuration below)

# 3. Start
docker compose up -d

# 4. Open
# http://localhost:8080
```

First run takes 2–3 minutes to download images. After that, starts in under 10 seconds.

---

## Configuration

All settings live in the `.env` file. Open it in any text editor:

```env
# Your company name (appears in dashboard and all emails)
COMPANY_NAME="My Company"

# Your public careers page URL
CAREERS_URL="https://yourcompany.com/careers"

# Claude AI — get a free key at https://console.anthropic.com
CLAUDE_API_KEY=sk-ant-api03-...

# Auto-shortlist candidates scoring above this (0-100)
AI_SHORTLIST_THRESHOLD=75

# Flag candidates scoring below this for rejection
AI_REJECT_THRESHOLD=35

# Your jobs inbox (Outlook / Office 365)
EMAIL_FROM=jobs@yourcompany.com
SMTP_HOST=smtp.office365.com
SMTP_PORT=587
SMTP_USER=jobs@yourcompany.com
SMTP_PASS=yourpassword
```

No other configuration needed. Docker handles the database automatically.

---

## Architecture

```
Browser (HR Dashboard)
      │
   Nginx (port 8080)
   ├── frontend/index.html     Single-page dashboard
   └── /api/* → backend:3000  API proxy
         │
   Node.js (Express)           REST API
         │
   PostgreSQL                  Multi-company databases
   ├── recruitflow_master      Company registry
   ├── rf_demo                 Demo company (sample data)
   └── rf_yourcompany          Your company's isolated data
```

**Tech stack:**
- Frontend: Vanilla HTML/CSS/JS — no framework, loads instantly
- Backend: Node.js + Express
- Database: PostgreSQL 15
- AI: Claude API (Anthropic)
- Email: Nodemailer (SMTP)
- Proxy: Nginx
- Containers: Docker Compose

---

## Multi-Company Setup (like Manager.io)

RecruitFlow supports multiple companies from one installation. When you open the app you see a business selector screen. Each company has a completely isolated database.

**Add a company:**
- Click **+ Add Business** on the selector screen
- Enter company name
- Choose: Demo data (to explore) or Empty (for real use)
- A new isolated database is created automatically

**Use cases:**
- `Demo Company` — explore with sample data
- `Elcome International` — your live company
- `Elcome UAT` — HR testing environment before deploying updates

---

## Connecting Your Jobs Inbox (Power Automate)

RecruitFlow does not read your inbox directly. Use Power Automate to forward CVs:

1. Create a new flow: **"When a new email arrives"** → trigger on `jobs@yourcompany.com`
2. Add action: **HTTP POST** to `http://YOUR_SERVER:8080/api/applicants/inbound`
3. Map email fields to form data:

```json
{
  "first_name":    "parsed from email",
  "last_name":     "parsed from email",
  "email":         "sender email",
  "phone":         "parsed from email",
  "country":       "parsed from email",
  "position":      "parsed from email",
  "cover_letter":  "email body",
  "unique_id":     "parsed unique ID"
}
```

4. Attach the CV file as `cv` multipart field

When a CV arrives: applicant is created → AI screening runs → acknowledgement email sent → Teams notification posted. All within 60 seconds of the email arriving.

---

## Microsoft Teams Notifications

Add your Teams incoming webhook URL in Settings → Integrations. RecruitFlow will post a card to your HR channel for each new application:

```
🆕 New application — Satheesh Manimuthu
💼 Customer Support Specialist · India
🤖 AI Score: 62/100 — Hold
```

---

## API Reference

All routes requiring a company use the `x-company: <slug>` header.

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/health` | None | System status |
| GET | `/api/companies` | None | List all companies |
| POST | `/api/companies` | None | Create company + database |
| DELETE | `/api/companies/:slug` | None | Delete company + database |
| GET | `/api/jobs` | x-company | List job openings |
| POST | `/api/jobs` | x-company | Create job opening |
| GET | `/api/applicants` | x-company | List applicants (filterable) |
| GET | `/api/applicants/:id` | x-company | Get applicant detail |
| POST | `/api/applicants/inbound` | x-company | Inbound from Power Automate |
| POST | `/api/applicants` | x-company | Manually add applicant |
| PUT | `/api/applicants/:id/stage` | x-company | Move pipeline stage |
| POST | `/api/applicants/:id/screen` | x-company | Re-run AI screening |
| POST | `/api/applicants/:id/notes` | x-company | Add HR note |
| GET | `/api/interviews` | x-company | List interviews |
| POST | `/api/interviews` | x-company | Schedule interview |
| PUT | `/api/interviews/:id/feedback` | x-company | Submit feedback |
| POST | `/api/email/send` | x-company | Send email to candidate |
| GET | `/api/settings` | x-company | Get settings |
| PUT | `/api/settings` | x-company | Save settings |

---

## Database Access

Connect any SQL client to your local PostgreSQL:

```
Host:     localhost
Port:     5432
Username: rfuser
Password: rfpass123
Database: recruitflow_master   (company registry)
          rf_demo              (demo data)
          rf_yourcompany       (your company)
```

Compatible with DBeaver, Azure Data Studio, pgAdmin, VS Code SQLTools.

---

## Useful Commands

```bash
# Start
docker compose up -d

# Stop
docker compose down

# View logs
docker logs recruitflow-backend --tail 50

# Rebuild after code changes
docker compose up -d --build

# Full reset (deletes all data)
docker compose down -v
docker volume rm recruitflow_db_data
docker compose up -d --build

# Database backup
docker exec recruitflow-db pg_dump -U rfuser rf_yourcompany > backup.sql

# Restore backup
cat backup.sql | docker exec -i recruitflow-db psql -U rfuser rf_yourcompany
```

---

## Development Workflow

```bash
# Your local dev (feature branch)
git checkout -b feature/my-new-feature
# ... make changes ...
docker compose up -d --build   # test locally at localhost:8080
git commit -m "Add feature"
git push origin feature/my-new-feature

# Merge to main when ready
git checkout main
git merge feature/my-new-feature
git push origin main
```

---

## Deploying to Production

**Azure VM (recommended for first deployment):**

```bash
# On your Azure Linux VM
git clone https://github.com/devWorldDivey/recruitflow.git
cd recruitflow
cp .env.example .env
nano .env   # fill in your values
docker compose up -d
```

Open port 8080 in your Azure NSG inbound rules. Access at `http://YOUR_VM_IP:8080`.

**Environment variables in production** — never commit your `.env` file. It is already in `.gitignore`.

---

## Project Structure

```
recruitflow/
├── frontend/
│   └── index.html          Single-page dashboard (no framework)
├── backend/
│   ├── server.js           Express API — all routes
│   ├── package.json
│   ├── Dockerfile
│   └── db/
│       ├── schema.sql      PostgreSQL schema (10 tables)
│       └── seed.sql        Sample data for demo company
├── nginx/
│   ├── Dockerfile
│   └── nginx.conf          Serves frontend + proxies /api
├── docker-compose.yml      Runs all 3 containers
├── .env.example            Configuration template
├── switch-env.sh           Switch between databases
└── .gitignore              Keeps .env and uploads private
```

---

## Contributing

Pull requests are welcome.

1. Fork the repo
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Commit your changes: `git commit -m 'Add amazing feature'`
4. Push: `git push origin feature/amazing-feature`
5. Open a Pull Request

For major changes, open an issue first to discuss.

---

## License

MIT — free to use, modify, and deploy for any company.

---

## Built by

[devWorldDivey](https://github.com/devWorldDivey) — Divey Anand

If this project helps you, please ⭐ star the repo!
