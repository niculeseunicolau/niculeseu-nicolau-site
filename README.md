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

The production D1 database contains two distinct migration histories with different files prefixed `0017`. The restore-test database and production database are not interchangeable. Never infer migration order from filenames alone and never re-run an applied migration.

| Migration | Purpose | Production state |
|---|---|---|
| `0001_initial.sql`–`0003_*.sql` | Legacy baseline | Existing baseline; do not re-run |
| `0004_safe_baseline_agent_reconciliation.sql` | Verified baseline ledger and mapping of the 12 legacy agents | Applied and verified |
| `0005_security_access_control.sql`–`0010_customer_operations_permission.sql` | Security, roles, training, customer operations and webchat guardrails | Applied and verified |
| `0011_central_knowledge_operational_memory.sql` | Governed knowledge, immutable versions and approved operational memory | Applied and verified |
| `0012_agent_execution_tools.sql` | Auditable execution records and permission-gated tools | Applied and verified |
| `0013_founder_reviewable_company_knowledge.sql` | Pechoty company profile seeded as a draft for Founder review, later approved | Applied and verified |
| `0014_durable_task_dispatch.sql` | Dependencies, acceptance criteria, retries, leases and scheduled dispatch | Applied and verified |
| `0015_independent_task_verification.sql`–`0016_human_verification_idempotency.sql` | Independent verification evidence and founder-only certification | Applied and verified |
| `0017_mothership_dual_channels.sql` | Shared STANDARD/ADVANCED execution-channel policy | Applied in production |
| `0018_document_artifact_store.sql` | Document artifact storage | Applied in production |
| `0017_operational_archive_and_editorial_packages.sql` | Task archive and editorial package schema | Applied only in the restore-test D1; not production |
| `0019_operational_archive_editorial_and_retry_recovery.sql` | Production catch-up for archive/editorial schema, dependency-only attempt repair and permanent-error quarantine | Applied in production on 15 Dec 2026 |
| `0020_social_hub_dispatch.sql` | Idempotent Social Hub outbox and per-channel delivery ledger | Applied in production on 15 Dec 2026 |
| `0021_event_driven_read_tools.sql` | Scoped read-only CRM and consented-conversation tools with explicit agent grants | Applied in production on 15 Dec 2026 |

The production D1 migration ledger was read directly on 15 Dec 2026 and contains `0019`, `0020` and `0021`. The historical `0017_operational_archive_and_editorial_packages.sql` remains a restore-test migration; it was not replayed in production. Do not infer migration order from filenames alone and never re-run an applied migration.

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

Open `/admin.html` and authenticate with the founder session.

Modules:
- Overview and CRM pipeline
- Gemini conversation with the IA Mãe
- Mothership: shared STANDARD and ADVANCED execution channels
- Agent directory, departments and approved knowledge
- Task queue, dependency state, human review, archival and audited recovery of permanent blocks
- Editorial packages and Social Hub
- Per-network manual handoff status, publication evidence and metrics ledger
- Integration readiness, training, customer operations, security and permissions

The five-minute Cron Trigger is configured for 07:00–23:00 `Africa/Luanda`; the Worker also checks each agent's work window. The dispatcher is bounded to one eligible task per cycle and respects dependencies, leases and retry limits. The first successful scheduled end-to-end production run, a successful Tavily search and actual agent `knowledge.search` tool execution have not yet been demonstrated. At the last production evidence check, `task_tool_executions` contained no `knowledge.search` records. A configured secret or enabled permission is not proof of successful execution.

The deployed reliability implementation preserves real `task_runs`, stops automatic retries for permanent provider/configuration failures, and avoids consuming attempts for dependency-only blocks. Founder-only recovery resets the retry counter only after an explicit reason; execution history remains intact. Migration `0019` is present in the production ledger and the current Worker is deployed. Production recovery and scheduled end-to-end execution still require evidence from real task runs before being marked operational.

The Mothership keeps one Worker, one D1 database and one IA Mãe (MOTHER). STANDARD/ADVANCED are logical execution channels, not separate offices or databases. Gemini, Groq and Workers AI remain ineligible for autonomous model execution until their free quota is confirmed for the actual account and configuration. No paid fallback is enabled.

## Editorial packages and Social Hub

Editorial packages support YouTube, Instagram, TikTok, Facebook and Pinterest in one package, with a separate paid-traffic creative type. Each package includes the hook, script, SEO caption, hashtags, image/video prompts, CTA, A/B variants and exactly three visual-search keywords. Source references retain URL, publisher, observation date, rights status, licence and attribution. Unknown or incomplete rights block external dispatch.

Internal editorial approval and external execution authorization are separate Founder decisions. The Social Hub creates an idempotent dispatch and a per-network status/evidence ledger. Authorizing a job only releases it for manual handoff; it does not publish, schedule, launch ads or spend money. A published result requires a per-channel external post reference and public URL.

Metricool is available through the ChatGPT connector, but the Pechoty Worker has no direct Metricool API connection. Metricool's own API requires Advanced or Custom; MCP access is available on Free. The ChatGPT connector is not callable directly from the Pechoty Worker. Buffer Free is limited to three connected channels, so it does not cover all five target networks alone. No paid aggregator has been selected. The current Social Hub is therefore manual handoff only; no automatic social publication or ad-spend integration is enabled.

Antigravity workspace profiles live in `.agents/agents/`:
- `pechoty-marketing` maps to the existing `MARKETING` role.
- `pechoty-producer` maps to the existing `PRODUCER` role for roteiro/redacção.
- `pechoty-creator` maps to the existing `CREATOR` role for design/direcção visual.
- Founder-supplied company truth is maintained in `.agents/knowledge/pechoty-operational-truth.md`; shared constraints are in `.agents/AGENTS.md`; the content workflow is in `.agents/skills/viral-content-production/`.
These are workspace profiles, not additional Pechoty OS agents. They do not receive Worker secrets. Tavily and other research providers are used only after a real authorized integration test; otherwise the agents use structured public research and report the limitation.

## Feature-branch verification

The combined feature branch is tracked in [PR #40](https://github.com/niculeseunicolau/niculeseu-nicolau-site/pull/40). GitHub Actions passed 71 automated tests on commit `d102bc544c44675ffd6a76bf49ab2257476c262b` (run `49470142404`). The PR remains a draft and has not been merged or deployed. No production D1 migration, Worker deployment, external provider call, social publication or paid campaign was performed. Public HTTP end-to-end smoke testing and a successful scheduled production agent execution remain unverified.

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

## Audit remediation status — completed 15 December 2026

The audit corrections were merged into `main` in PR #41 (merge commit `1fb977767c011ec6de8226e0c4b0cdd3270ff77b`). The production validation record was updated in commit `9c8b01621f3ce8d1f0eb015a53cc77dcfb8d9e82`.

### Verified production state

- **CI:** GitHub Actions `phase6-validation` passed; the suite ran 78 tests with result `OK`.
- **Cloudflare Pages:** the public Pechoty site and admin login page were fetched successfully from the production domain. The production branch is `main`; the latest deployment completed with status `success`.
- **Worker:** `niculeseu-company-api` version 145 is active at 100% traffic (Cloudflare deployment inventory checked 15 Dec 2026). The public `GET /health` endpoint returned `status: ok`; D1 returned `ok`, and phases 5, 6, 7, 7B, 14 and 15 report `ready`.
- **D1:** a pre-change export/bookmark was created. Migrations 0019 and 0020 were already present and were not replayed. Migration `0021_event_driven_read_tools` was applied once and verified: 12 active agents, two enabled read-only tools, three CRM-read grants and two consented-conversation-read grants.
- **Roster:** exactly 12 official agents are preserved. Arbitrary agent creation is disabled.
- **Webchat:** the webchat uses the same-origin Pages proxy. Human responses are exposed only for the matching session and a conversation with granted consent. The administrative inbox and manual appointment decisions are deployed.
- **Operations:** document listing, persistent integration-test states, event-driven internal task routing, failure diagnosis routing and evidence-based autonomy/recovery metrics are deployed.
- **Access control:** unauthenticated access to the administrative integration endpoint returned HTTP 401, as expected; no authentication bypass was used during the public smoke tests.

### Deliberate operational gates and remaining limits

- Gemini, Groq and Workers AI secrets are present, but free-quota and applicable data-policy confirmations remain false. The health endpoint reports `configured_ai_providers: 0` and the independent evaluator as `not_configured`. Therefore, live LLM task execution and independent AI evaluation remain blocked until zero-cost eligibility and data policy are verified; a secret alone is not proof of free usage.
- Image generation and audio transcription are not exposed as agent tools until real handlers and storage paths exist.
- WhatsApp and Notion are not live integrations. Social publishing remains a governed manual handoff; public posting, payments and contracts require human approval.
- `worker/index.js` and `admin.html` remain large monolithic files. Splitting them into domain modules is documented maintenance debt and should be done separately with parity tests.


## Deployment

Cloudflare Pages project: `niculeseu-nicolau-site` (production branch: `main`).

Cloudflare Worker: `niculeseu-company-api`.

D1 database: `niculeseu-company-crm`.

No paid dependency is required by the static frontend. External AI and messaging providers may have their own quotas, eligibility rules or charges; confirm provider terms before enabling them.

## Current delivery status — 15 December 2026

The current implementation status is maintained in [Padrão próprio de entrega de produto e engenharia](docs/operating-model/product-delivery-standard.md). That standard is the acceptance contract for all future work and distinguishes code integration, preview validation and production validation.

### Phase 11C — private media library

- PR #52 and #53: media safety boundary and explicit default-closed Workers AI quota flags.
- PR #54 and #55: founder-authenticated upload, owner-scoped metadata and private content retrieval with audit.
- PR #56: Biblioteca multimédia in the existing admin panel.
- PR #57: explicit owner identity, stable idempotency across retries, audio playback, method handling and Pechoty's delivery standard. CI and Worker preview build passed.
- PR #58 (em validação): remoção auditada e recuperável de ficheiros, contrato HTTP completo e controlos de recuperação para estados quarantined/deleted.
- Cloudflare Pages production deployment for commit `d0e6c460fcb238f14c210075e65ebf8e9c84a12f` completed successfully. The Cloudflare Worker was also automatically deployed from the same main-branch commit: production version 162, deployment ID `2b30558f-3576-4bb2-a0fe-d141ee256819`, completed at 2026-12-15 21:16:44 UTC. This deployment does not make the media backend operational because migration 0025 and R2 are still absent.
- A read-only production D1 query confirmed that `media_assets` does not exist and migration 0025 is not recorded.
- The Cloudflare R2 API returned 403 with `Please enable R2 through the Cloudflare Dashboard`; no R2 bucket or binding exists. No production media upload has been demonstrated.
- Image generation and audio transcription remain disabled. A private file library is not a media-generation integration.

### Release boundary

A merged PR or green preview is not a production release. Do not apply migration 0025, create/configure R2 resources or activate provider calls until D1 backup/restore evidence, account resource, zero-cost/overage controls and Founder authorization have been verified. Pages and Worker were automatically deployed by the main-branch integration above; these deployments did not activate the media backend. The current Worker path intentionally fails closed while its prerequisites are absent.

### Completion discipline

Every task must close the complete path across UI, API, permissions, validation, persistence, audit, failure recovery and tests. A blocked external dependency must remain visibly blocked and must never be represented as a completed feature. The root cause, evidence and next action must be recorded; no hidden follow-up tasks.
