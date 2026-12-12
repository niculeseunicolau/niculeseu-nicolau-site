# Pechoty Entertainment — AI Office

A founder-led digital business workspace for delivering AI services to companies, independent professionals and individuals.

## Product direction

Pechoty combines:
- AI marketing research and content production
- AI-assisted sales and lead qualification
- CRM and customer follow-up
- Internal operations and task coordination
- A founder-controlled AI office led by the "IA Mãe"

The founder retains approval authority for public publishing, payments, contracts, bulk outreach and other sensitive actions.

## Current architecture

- Public website: static HTML/CSS/JavaScript on Cloudflare Pages.
- Private office: `admin.html` on Cloudflare Pages.
- API: Cloudflare Worker `niculeseu-company-api`.
- Database: Cloudflare D1 `niculeseu-company-crm`.
- AI provider: Gemini API called server-side by the Worker.
- Credentials: Cloudflare Worker Secrets only.

## Database migrations

The production D1 database contains a legacy history with two different files prefixed `0003`. Their historical execution order is not inferred. **Never re-run either legacy 0003 file.**

| Migration | Purpose | Production state |
|---|---|---|
| `0001_initial.sql` | Original leads table | Existing baseline |
| `0002_ai_office.sql` | Agents, tasks, conversations and messages | Existing baseline |
| `0003_admin_sessions.sql` | Founder sessions | Existing baseline |
| `0003_operational_intelligence.sql` | Task runs, events, department messages, knowledge and approvals | Existing baseline |
| `0004_safe_baseline_agent_reconciliation.sql` | Verified baseline ledger and mapping of the 12 legacy agents | Applied and verified |
| `0005_security_access_control.sql` | Role permissions, revocable sessions, login/contact throttling, approval integrity and security audit | Applied and verified in production on 12 Dec 2026 |

The `0004` and `0005` migrations are additive. Migration `0005` does not alter or delete existing agent, task, lead, message, approval or execution history. Production `0005` was applied only after a fresh D1 export and a successful isolated restore/migration test.

## Worker secrets and variables

Required:
- `ADMIN_TOKEN` — Secret used to protect all admin API routes.

For Gemini chat:
- `GEMINI_API_KEY` — Secret. Never expose it in frontend code.
- Optional `GEMINI_MODEL` — plain-text variable; defaults to `gemini-3.8-flash`.
- Optional `GROQ_API_KEY` — Secret. Agents assigned to Groq fall back to Gemini when this secret is absent.
- Optional `GROQ_MODEL` — plain-text variable; defaults to `llama-3.3-70b-versatile`.
- Optional `AI` — Cloudflare Workers AI binding; used only when configured.

WhatsApp Cloud API is not active until these are configured and end-to-end tests pass:
- `WHATSAPP_ACCESS_TOKEN` — Secret.
- `WHATSAPP_PHONE_NUMBER_ID` — variable.
- `WHATSAPP_VERIFY_TOKEN` — Secret.
- Webhook verification and message send/receive flows must be implemented and tested before claiming availability.

## Admin workspace

Open `/admin.html` and authenticate with `ADMIN_TOKEN`.

Modules:
- Overview and CRM pipeline
- Gemini conversation with the IA Mãe
- Agent directory
- Task registration, assigned-agent execution and run history
- Real operational event feed
- Shared knowledge storage with department access
- Leads CRM
- Integration readiness
- Security and permissions: role matrix, session controls, agent tool grants (deny by default) and security audit

Tasks are recorded in D1. An assigned task can be executed explicitly by its agent from the task queue; the selected provider, model, output and errors are recorded in D1. This is controlled execution, not unattended autonomous scheduling. Gemini chat and agent execution are active only when a supported provider is configured. WhatsApp and Notion remain pending integrations until their complete flows are implemented and tested. The approvals table is reserved for founder decisions; no external publishing, payment, contract or bulk-contact action is executed by an agent.

## Security principles

- `ADMIN_TOKEN` is held only as a Cloudflare Worker Secret and is exchanged for a server-side session cookie (`HttpOnly`, `Secure`, `SameSite=Lax`).
- Sessions have a 14-day absolute lifetime and expire after 7 days without activity; logout revokes the session.
- Admin routes use server-side role/action permissions. Unmapped routes and missing permissions are denied.
- Login is limited to five failed attempts per IP in 15 minutes. The public contact form is limited to five requests per IP and three per email in 10 minutes.
- Request bodies are JSON and bounded; API responses include security headers and `Cache-Control: no-store`.
- Public `/health` reports availability only; it does not expose internal counts.
- Approval decisions are bound to the action type, title and exact payload hash, and expire after 24 hours. Legacy approvals without integrity metadata cannot be decided.
- Agent tool permissions default to deny. No external tool executor is active, and no agent has a tool grant.
- The roles `operator` and `auditor` are defined, but individual user accounts and role assignment are not yet provisioned.
- Sensitive external actions require founder approval. Approval alone does not execute an external action.
- Never store credentials in GitHub, Pages assets, browser storage or source files.

## Operating architecture

- [Phase 1 — Organisational architecture](docs/operating-model/phase-1-organizational-architecture.md)
- [Phase 2 — Agent operating architecture](docs/operating-model/phase-2-agent-operating-architecture.md)
- [Phase 3 — Technical execution blueprint](docs/operating-model/phase-3-technical-blueprint.md)
- [Phase 4A — Safe baseline and legacy-agent reconciliation](docs/operating-model/phase-4a-safe-baseline-agent-reconciliation.md)
- [Phase 4B — Security, permissions and operational control](docs/operating-model/phase-4b-security-access-control.md)
- [Phase 5 — Agent training and customer operations](docs/operating-model/phase-5-agent-training-customer-operations.md)

Phase 5 migrations 0006–0009 and runtime changes are under draft review. Schema, curricula and webchat rate-limit migration have been tested on an isolated restored D1 database; no Phase 5 migration has been applied to production. Preview builds and authenticated end-to-end tests remain separate release gates.

## Deployment

Cloudflare Pages project: `niculeseu-nicolau-site` (production branch: `main`).

Cloudflare Worker: `niculeseu-company-api`.

D1 database: `niculeseu-company-crm`.

No paid dependency is required by the static frontend. External AI and messaging providers may have their own quotas, eligibility rules or charges; confirm provider terms before enabling them.
