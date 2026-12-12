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

Apply migrations in order to the existing D1 database:

1. `migrations/0001_initial.sql` — original leads table.
2. `migrations/0002_ai_office.sql` — agents, tasks, AI conversations/messages and automation events.
3. `migrations/0003_operational_intelligence.sql` — agent model assignments, execution runs, operational events, department messages, shared knowledge and human approvals.

The second migration is additive and preserves existing leads.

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

Tasks are recorded in D1. An assigned task can be executed explicitly by its agent from the task queue; the selected provider, model, output and errors are recorded in D1. This is controlled execution, not unattended autonomous scheduling. Gemini chat and agent execution are active only when a supported provider is configured. WhatsApp and Notion remain pending integrations until their complete flows are implemented and tested. The approvals table is reserved for founder decisions; no external publishing, payment, contract or bulk-contact action is executed by an agent.

## Security principles

- Admin API requires a server-side bearer token.
- Gemini credentials stay on the Worker.
- Inputs are validated and bounded.
- Sensitive external actions require founder approval.
- Do not store credentials in GitHub, Pages assets, browser storage or source files.

## Deployment

Cloudflare Pages project: `niculeseu-nicolau-site` (production branch: `main`).

Cloudflare Worker: `niculeseu-company-api`.

D1 database: `niculeseu-company-crm`.

No paid dependency is required by the static frontend. External AI and messaging providers may have their own quotas, eligibility rules or charges; confirm provider terms before enabling them.
