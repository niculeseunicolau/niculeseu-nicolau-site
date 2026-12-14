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
- AI providers: Gemini, Groq and optional Cloudflare Workers AI, called server-side by the Worker.
- Research provider: Tavily through the permission-gated `web.search` tool for SCOUT and RESEARCH.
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
| `0006_identity_training_customer_operations.sql` | Individual identity/MFA schema, training, tool catalogue and customer operations | Applied in production on 12 Dec 2026 |
| `0007_agent_curricula_and_tool_catalog.sql` | Curricula for the 12 existing agents and disabled tool catalogue | Applied in production on 12 Dec 2026 |
| `0008_sales_complete_playbook.sql` | SALES operating playbook | Applied in production on 12 Dec 2026 |
| `0009_webchat_runtime_guardrails.sql` | Webchat traffic guardrails | Applied in production on 12 Dec 2026 |
| `0010_customer_operations_permission.sql` | Founder-only customer operations permission | Applied in production on 12 Dec 2026 |
| `0011_central_knowledge_operational_memory.sql` | Governed knowledge, immutable versions and approved operational memory | Applied and verified in production on 13 Dec 2026 |
| `0012_agent_execution_tools.sql` | Auditable, idempotent execution records and permission-gated knowledge, web-search and CRM tools | Applied and verified in production on 13 Dec 2026 |
| `0013_founder_reviewable_company_knowledge.sql` | Source-backed Pechoty company profile seeded as a draft for Founder review | Applied and verified in production on 13 Dec 2026 |
| `0014_durable_task_dispatch.sql` | Task dependencies, acceptance criteria, retries, leases, correlation IDs and scheduled dispatch | Applied and verified in production on 13 Dec 2026 |
| `0015_independent_task_verification.sql` | Explicit verification state and task verification evidence history | Applied and verified in production on 14 Dec 2026 |
| `0016_human_verification_idempotency.sql` | Prevents duplicate founder certification for the same task execution | Applied and verified in production on 14 Dec 2026 |
| `0017_operational_archive_and_editorial_packages.sql` | Auditable task archival and Founder-governed editorial package storage | Applied and tested in isolated preview D1 only; not applied to production |

Migrations `0004`–`0016` are applied in production. Migration `0017` is a new additive migration on the feature branch and has been applied only to the isolated preview D1; it has not been applied to production. Do not deploy the new Worker code to production until `0017` is separately approved and applied after the preview validation. Migrations `0015`–`0016` were applied on 14 Dec 2026 after a complete SQL export of production D1; the export completed and recovery bookmark `0000005e-00000000-00005140-6ec75694844ebff088e102d05334efe5` was recorded. The migration ledger, `tasks.verification_status`, `task_verifications`, all three verification indexes and founder permission `tasks.verify` were verified in production. Existing 15 tasks remain `needs_human_review`; none were automatically certified. Phase 8 implementation closed on 14 Dec 2026: deterministic verification, founder-only review, evidence history, dependency gates and the independent semantic verifier are deployed. GitHub Actions passed all 20 automated tests (including 8 Phase 8 tests). Production Worker deployment `003d1b5b-c34d-4403-8078-6297c5126b82` serves 100% of traffic; its current bundle contains strict criteria coverage, score validation and daily quota reservation. Existing bindings and secrets were preserved. Semantic AI verification remains disabled by default until free quota is confirmed and explicitly approved; no AI credits were consumed. Public HTTP end-to-end smoke testing was not completed and is not claimed. Migration `0013` adds one company-profile record as `draft`; it does not auto-approve knowledge. A read-only production check on 14 Dec 2026 confirmed that the Pechoty company profile was later approved and is now `approved`; approved company knowledge is available through the permission-gated `knowledge.search` tool. Before applying `0014`, a complete production D1 SQL export was generated and its recovery bookmark recorded. The migration was first validated against the isolated preview D1, then applied to production and verified through the migration ledger and schema.

## Worker secrets and variables

Required:
- `ADMIN_TOKEN` — Secret used to protect all admin API routes.

For Gemini chat:
- `GEMINI_API_KEY` — Secret. Never expose it in frontend code.
- Optional `GEMINI_MODEL` — plain-text variable; defaults to `gemini-3.8-flash`.
- Optional `GROQ_API_KEY` — Secret. Agents may prefer Groq; failed requests fall back to Gemini or Cloudflare Workers AI. The integration test remains strict and reports the actual Groq failure.
- Optional `GROQ_MODEL` — plain-text variable; defaults to `llama-3.3-70b-versatile`.
- Optional `TAVILY_API_KEY` — Secret used by the `web.search` tool for SCOUT and RESEARCH. A configured secret does not prove a successful search.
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
- Task registration, assigned-agent execution, dependency states, human review queue and auditable archival
- Editorial packages by channel/date with Founder approval
- Real operational event feed
- Shared knowledge storage with department access
- Leads CRM
- Integration readiness
- Security and permissions: role matrix, session controls, agent tool grants (deny by default) and security audit

Tasks are recorded in D1. Autonomous scheduling uses a five-minute Cron Trigger restricted to 07:00–23:00 `Africa/Luanda`; the Worker checks the same local operating window and each agent’s configured work window. There is no global midday blackout; per-agent windows still govern eligibility. The dispatcher claims at most one eligible task per cycle, respects dependency order, passes completed predecessor deliverables into downstream agent context, records acceptance criteria and correlation IDs, and applies bounded retries and lease recovery. Migration `0014`, Worker code and the Cron Trigger are deployed. The first successful scheduled end-to-end task run, Tavily search and recovery-path tests are still pending; `task_tool_executions` remains at zero at the last verification. Tool calls are recorded with idempotency keys. The implemented tools are `knowledge.search`, Tavily-backed `web.search`, and `crm.lead.create`; CRM creation requires exact lead data in the task. Phase 8 implementation was closed on 14 Dec 2026. GitHub Actions passed 20 automated tests (8 specific to Phase 8); production D1 migrations `0015`–`0016` were applied and verified after a complete SQL export. The 15 legacy tasks remain in `needs_human_review`, not auto-certified. The independent second-agent verifier is deployed behind `INDEPENDENT_VERIFIER_ENABLED` and `INDEPENDENT_VERIFIER_DAILY_LIMIT`, disabled by default until free quota and explicit approval; no model credits were consumed. Worker deployment `003d1b5b-c34d-4403-8078-6297c5126b82` serves 100% of traffic and preserves the production bindings and secrets. Public HTTP end-to-end smoke tests were not completed and are not claimed. Phase 8 implementation is closed; semantic AI activation and external runtime smoke tests remain subsequent controlled operations. This is not yet a certified independent-verification engine or full multi-agent autonomous workflow. WhatsApp and Notion remain pending integrations until their complete flows are implemented and tested. Payments, outbound messaging, booking confirmation and other sensitive external actions remain disabled; approval alone does not execute an external action.

## Editorial packages and Antigravity agents

The private office includes a governed editorial workspace. Each package is scoped to one channel (YouTube, Instagram, TikTok, Facebook or paid-traffic creative), planned date/time in Africa/Luanda, campaign, audience, three-second hook, script, SEO caption, hashtags, image/video prompts, CTA, A/B variants and source references. Editing uses an optimistic timestamp check; only the Founder can approve or reject packages awaiting review. Internal approval does not publish, schedule externally, launch ads, set budgets or enable billing.

The official handoff remains manual through [Meta Business Suite](https://business.facebook.com/) and [TikTok Studio](https://www.tiktok.com/tiktokstudio). No automatic social publishing or ad-spend integration is enabled.

Antigravity workspace profiles live in `.agents/agents/`:
- `pechoty-marketing` maps to the existing `MARKETING` role.
- `pechoty-producer` maps to the existing `PRODUCER` role for roteiro/redacção.
- `pechoty-creator` maps to the existing `CREATOR` role for design/direcção visual.
- Founder-supplied company truth is maintained in `.agents/knowledge/pechoty-operational-truth.md`; shared constraints are in `.agents/AGENTS.md`; viral content workflow is in `.agents/skills/viral-content-production/`.
These are workspace profiles, not additional Pechoty OS agents. The company-truth file is a repository reference awaiting registration and Founder approval in Central Knowledge Base; it is not yet asserted as approved production knowledge. They do not receive Worker secrets. Tavily and Pinterest are used only when a real authorized connection is available; otherwise the agents use structured public research and report the limitation.

The task review queue exposes all unarchived tasks in `needs_human_review`. Founder-only archival preserves the original task and verification status, stores a reason and audit event, and does not certify the task. Archived pending tasks are excluded from manual execution and Cron dispatch. Dependency failures are shown as blocked without consuming retry attempts; permanent provider-configuration errors fail fast. The independent verifier's daily quota uses the Africa/Luanda calendar day.

GitHub Actions passed 56 automated tests on commit 09c48c0148589c8c96cb5ad12ba16670d46f31f4 (run 49416536343). Later commits only updated documentation of the production knowledge draft; no application code or test logic changed after that passing run. The feature branch has not been merged or deployed to production. Public HTTP end-to-end smoke testing and a successful scheduled agent execution remain unverified.
## Security principles

- `ADMIN_TOKEN` is held only as a Cloudflare Worker Secret and is exchanged for a server-side session cookie (`HttpOnly`, `Secure`, `SameSite=Lax`).
- Sessions have a 14-day absolute lifetime and expire after 7 days without activity; logout revokes the session.
- Admin routes use server-side role/action permissions. Unmapped routes and missing permissions are denied.
- Login is limited to five failed attempts per IP in 15 minutes. The public contact form is limited to five requests per IP and three per email in 10 minutes.
- Request bodies are JSON and bounded; API responses include security headers and `Cache-Control: no-store`.
- Public `/health` reports availability only; it does not expose internal counts.
- Approval decisions are bound to the action type, title and exact payload hash, and expire after 24 hours. Legacy approvals without integrity metadata cannot be decided.
- Agent tool permissions default to deny. Production grants are explicit: `knowledge.search` is available to active agents; `web.search` is granted to SCOUT and RESEARCH when Tavily is configured; `crm.lead.create` is granted to SALES and SUPPORT. Tool catalog and permission checks are enforced server-side. Payments, outbound messaging and booking confirmation remain disabled.
- Agent training evaluations request structured JSON from Gemini/Groq, parse balanced JSON objects, validate the assessment schema and try the next independent provider when a response is malformed. Invalid assessments are not persisted as training results.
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
- [Phase 6 — Central knowledge and operational memory](docs/operating-model/phase-6-central-knowledge-operational-memory.md)
- [Phase 7B — Operational foundation hardening](docs/operating-model/phase-7b-operational-foundation.md)
- [Phase 7B — Durable task dispatch](docs/operating-model/phase-7b-durable-task-dispatch.md)
- [Phase 8 — Independent verification](docs/operating-model/phase-8-independent-verification.md)

Phase 6 code and migration `0011`, Phase 7A migration `0012`, and Phase 7B migrations `0013`–`0014` are integrated. Phase 7A is not yet certified: no successful production tool execution or Tavily-backed end-to-end research run has been recorded. Phase 7B dispatcher infrastructure is deployed, but its first scheduled production run and retry/lease recovery behaviour still require live verification. Dependent agents now receive the completed outputs of predecessor tasks. Phase 8 code is integrated, but independent semantic verification, production D1 migrations and integrated runtime smoke tests remain open; do not certify the phase as operational. The production Pages deployment is built from `main`.

## Deployment

Cloudflare Pages project: `niculeseu-nicolau-site` (production branch: `main`).

Cloudflare Worker: `niculeseu-company-api`.

D1 database: `niculeseu-company-crm`.

No paid dependency is required by the static frontend. External AI and messaging providers may have their own quotas, eligibility rules or charges; confirm provider terms before enabling them.
