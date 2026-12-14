# Phase 11 — Model routing, tool integrations and production automation

Status: IN PROGRESS — two-channel Motherboard implementation on branch `phase-11-motherboard-two-lane`; not merged, not deployed, and migration `0017` is not applied to production.
Owner: Founder approval required for external effects, paid services and credentials.
Budget constraint: USD 0. Paid usage, trials that auto-convert, credits, subscriptions and billable fallback are prohibited.

## Objective

Make the existing 12-agent Pechoty runtime operate through one native serverless control plane with two isolated logical channels: STANDARD for research and lower-complexity text work, and ADVANCED for complex reasoning, analysis, code, planning and production. Route only to allowlisted models, enforce data classification and free-only controls, and expose tools through one permission-gated execution bus. Do not label a capability operational until its API call and deliverable have been verified.

This phase belongs to the Pechoty Entertainment repository and Cloudflare Worker. It is not the separate KONEKTA OS/Floot project.

## Verified baseline

- Worker currently supports Gemini, Groq and Cloudflare Workers AI.
- Tavily-backed `web.search` is permission-gated for SCOUT and RESEARCH.
- The production baseline executable tool catalogue contains `knowledge.search`, `web.search` and `crm.lead.create`; on the Motherboard branch, six additional adapters are implemented for private artifact/document work, isolated website previews, video-preparation packages, FLUX images, Whisper transcription and founder-reviewable PR requests.
- Tool execution is recorded with idempotency keys; permissions default to deny; tools requiring human approval are excluded from autonomous execution.
- The dispatcher executes at most one eligible task per five-minute Cron cycle, respects predecessor dependencies, bounded retries, leases and Africa/Luanda work schedules.
- Before 11A, model selection was spread across agent configuration and provider handlers, and fallback could attempt providers without credentials.
- 11A established a central server-side model registry. The Motherboard branch replaces provider-only routing with the two-lane resolver, exact provider/model allowlists, data-classification rules, per-channel request reservations and a fail-closed route status.
- Free-quota flags default to `false` in both normal and preview Wrangler variables. Credentials alone do not authorize routing. Provider quotas and model IDs still require account-level verification; the registry does not claim they are verified.
- The first 11A implementation does not require a D1 migration: the registry is server-side configuration, not persisted user data. No production D1 schema was changed.
- No authenticated production end-to-end execution has yet certified the full multi-agent workflow.
- Teamily AI is a separate human+agent collaboration platform. Its public site describes agents, teams, connected context, memory, studios, skills/connectors and scheduling. Its published Free plan has limited agent/task/usage capacity. No supported public API contract for controlling Teamily agents from this Worker has been verified; therefore it is NOT an active backend integration.
- Official Qwen documentation lists Qwen4 models and API/function-calling capabilities. Model availability and free quota depend on region and model. Qwen4-35B-A3B has a documented 1-million-token free quota in the Singapore region for 90 days; this must be confirmed in the user's own console before use. Do not assume Qwen4-Max or other regions are free.

## Architecture contract

### 1. Model registry and router

Create a central, server-side model registry with:
- provider, model ID, task classes, modalities, context/output limits when officially documented;
- configured/verified/disabled status;
- free quota status and expiry only when confirmed by provider;
- request timeout, output limit, retry policy and fallback chain;
- cost policy: free-only; no paid fallback;
- last successful test timestamp and safe error category.

Routing policy:
- classify task by capability: reasoning/planning, fast text, structured JSON, research, coding, vision, image generation, audio, video;
- choose only a provider/model with a verified capability and explicit agent permission;
- prefer the lowest-cost eligible route, with quality requirements and deterministic fallback;
- fail closed when quota/price/free status is unknown or exhausted;
- never silently switch to a paid endpoint;
- log provider/model and task outcome without logging secrets or sensitive prompt content.

Initial candidates (not yet certified):
- Gemini: existing provider; verify current model IDs and quota.
- Groq: existing provider; verify currently configured model ID and free-tier conditions.
- Cloudflare Workers AI: existing binding; verify model availability and account quota.
- Qwen/Alibaba: excluded after the user's console showed zero remaining free quota. No key or route is installed.
- Qwen Chat/Cloud: excluded from this implementation.
- Teamily AI: manual platform evaluation only until official API/connector and plan limits are confirmed.

### 2. Tool registry and capability adapters

Extend the current catalogue only with real, testable adapters. Every adapter must have:
- input schema and output schema;
- server-side implementation;
- per-agent allow/deny permission;
- risk classification and approval requirement;
- timeout, bounded retry, idempotency and audit record;
- test fixture and a successful safe test.

Capability groups to evaluate:
- research/search and approved knowledge;
- code/repository operations and website build/deploy;
- image generation/editing;
- video generation/editing;
- speech, transcription and audio;
- document, presentation and spreadsheet production;
- CRM, lead qualification and marketing analytics;
- publishing and messaging (draft-only until explicit approval).

Do not create placeholder tool records that imply functionality. A catalogue entry is enabled only after the adapter is implemented and verified.

### 3. Agent capability profiles

Map the existing agents to capabilities and permissions, preserving the existing agent records:
- MOTHER: task decomposition, routing, delegation and dependency management.
- SCOUT/RESEARCH: sourced research and evidence capture.
- ANALYST: data validation, metrics and structured analysis.
- PRODUCER/CREATOR: scripts, storyboards, creative briefs and production assets.
- MARKETING: campaigns, channel plans, copy and measurement.
- SALES/SUPPORT: lead qualification, CRM and customer support.
- OPERATIONS/ADMIN: workflows, governance and access controls.
- COMMUNITY: moderation drafts and community operations.

Do not assign image/video tools to agents until the relevant provider adapter exists. No external publication, outbound messages, contracts, payments or account/security changes without Founder approval.

### 4. Production pipelines

Implement reusable, auditable workflows with explicit handoffs:
- Website: brief → research → structure/copy → code/build → QA → preview → human approval → publish.
- Video: brief → research/script → storyboard → image/video/audio assets → edit/assemble → QA → approval → publish.
- Image: brief → generation/edit → rights/brand/fact review → approval → delivery.
- Marketing: market research → ICP/positioning → campaign assets → review → approval → schedule/publish → measurement.
- Commercial service: discovery → scope → proposal draft → human approval → delivery → acceptance → invoice/payment record only when confirmed.

Each stage records inputs, output artifact, owner, dependencies, acceptance criteria, evidence and status. A plan is not an execution; a generated script is not a video; a preview is not a published website.

### 5. Quota and cost guardrails

- Default to free-only providers and explicit free-quota enforcement where supported.
- Track actual local request counts separately from provider-reported usage.
- Never fabricate remaining quota, cost, renewal date or usage.
- Disable paid overage, auto top-up, auto-upgrade and paid fallback.
- Reserve a quota budget for critical tasks; pause non-critical tasks when the free allowance is low or unknown.
- Do not run quota-consuming tests without explicit approval and confirmed free allowance.

### 6. Teamily AI assessment

Evaluate Teamily separately as a possible operator workspace:
- confirm account's actual plan and remaining usage;
- inspect available Connectors, Skills, Schedule and agent-team features in the account;
- determine whether an official API, webhook, MCP server or supported connector exists;
- test export/import and data ownership before moving company knowledge;
- do not duplicate the Pechoty source of truth or make Teamily a required dependency.
Until those checks are complete, mark Teamily as `MANUAL_EVALUATION`, not connected.

### 7. Qwen onboarding

- Qwen Chat is for manual model evaluation in the browser.
- QwenCloud API is the candidate for Worker integration.
- Verify region, exact model ID, free quota, expiry, rate limits and free-only/overage controls in the account.
- Store any API key only as a Cloudflare Worker secret after the Founder explicitly approves and supplies it through the secure dashboard/secret workflow.
- First integration test must use a non-sensitive synthetic prompt and remain within confirmed free quota.
- Do not treat community-hosted Hugging Face demos as production APIs or guaranteed availability.

## Delivery sequence

11A. Central model registry and safe routing for Gemini, Groq and Workers AI. Keep free-quota confirmations disabled until the Founder verifies the provider's actual free allowance. Do not add Qwen in this sub-phase.
11B. Add Qwen only after secure credential setup and account-level confirmation of model, region, quota, expiry and overage controls.
11C. Expand the executable tool catalogue with verified adapters, beginning with code/repository and document workflows, then image/audio/video.
11D. Add the agent-to-tool capability matrix and reusable production pipelines.
11E. Evaluate and integrate Teamily only if a supported interface and suitable account plan are confirmed.
11F. Complete quota/cost controls and operator visibility across every provider and tool.
11G. Run isolated/synthetic tests, then controlled production smoke tests with explicit approval. The full operational validation of all phases remains a final, separate sign-off.

## Acceptance criteria

- No model/provider is labelled active unless a safe request succeeds.
- Every agent has an explicit model policy, capability list and tool permissions.
- Model routing records actual provider/model and fallback reason.
- Unknown/exhausted free quota blocks the call; no paid fallback occurs.
- Every enabled tool has an implemented adapter, schema, permission check, idempotency, audit and successful test.
- Pipelines create inspectable artifacts and cannot skip quality/approval gates.
- Teamily remains clearly marked manual until a supported integration is proven.
- No secrets, production D1 schema, paid usage or external side effects are changed without approval.
- CI passes; production deployment and authenticated runtime tests are recorded separately.

## Known gaps and non-goals

- Public Teamily pages do not establish a supported API for this Worker.
- Qwen is excluded; its displayed account quota was 0/0.
- Provider-reported quotas and costs are not uniformly available through current integrations.
- On the Motherboard branch, image and audio adapters are implemented but disabled until the corresponding free-quota and account-plan flags are explicitly confirmed; video is a production package, not a generated video.
- Branch code and migration `0017` are not merged, deployed or applied to production. No provider API calls have been made.
