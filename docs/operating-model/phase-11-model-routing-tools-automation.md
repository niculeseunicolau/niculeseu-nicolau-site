# Phase 11 — Model routing, tool integrations and production automation

Status: histórico de desenho, actualizado em 21-12-2026. O registry actual usa Gemini, Z.AI e OpenRouter; Groq foi removido do runtime/fallback. Workers AI permanece gated off. A elegibilidade externa e a aplicação de migrations em produção não foram revalidadas nesta execução.
Owner: Founder approval required for external effects, paid services and credentials.
Budget constraint: USD 0. Paid usage, trials that auto-convert, credits, subscriptions and billable fallback are prohibited.

## Objective

Make the existing 12-agent Pechoty runtime select an eligible model and authorized tool for each task. Only capabilities with a real adapter, storage path and verified provider call may be declared operational; image/video generation is not currently implemented. Do not label a capability operational until its API call and deliverable have been verified.

This phase belongs to the Pechoty Entertainment repository and Cloudflare Worker. It is not the separate KONEKTA OS/Floot project.

## Verified baseline

- O registry actual suporta Gemini, Z.AI e OpenRouter; Groq foi retirado e Workers AI não é elegível sem confirmação explícita de plano/quota/overage.
- Tavily Search/Extract first use the documented keyless mode without an account API key, subject to Tavily fair-use limits. An account-key fallback is permitted only after both `TAVILY_FREE_QUOTA_CONFIRMED` and `TAVILY_PAID_OVERAGE_DISABLED` are explicitly `true`; both default to `false` in normal and preview Wrangler configuration. Ordinary keyless errors never trigger account-key fallback.
- The current executable tool catalogue documents `knowledge.search`, `web.search` and `crm.lead.create`. The last tool is restricted to SALES and SUPPORT.
- Tool execution is recorded with idempotency keys; permissions default to deny; tools requiring human approval are excluded from autonomous execution.
- The dispatcher executes at most one eligible task per five-minute Cron cycle, respects predecessor dependencies, bounded retries, leases and Africa/Luanda work schedules.
- Before 11A, model selection was spread across agent configuration and provider handlers, and fallback could attempt providers without credentials.
- O registry central actual selecciona modelos Gemini, Z.AI e OpenRouter por canal; expõe estado sem Secrets e limita fallback a fornecedores que passam os gates de quota, billing e dados.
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
- QwenCloud: candidate; add only after Founder creates a key in the official console and confirms free-only quota/region. Never ask the user to paste secrets into chat.
- Qwen Chat web interface: manual evaluation only, not a Worker API integration.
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

## Verified progress — 15 December 2026

- **11A — complete as code delivery:** PR #31 is merged into `main`; GitHub Actions passed. This does not activate any provider: the free-quota and billing-policy flags remain closed until verified in the provider accounts.
- **11C — integrated as code, runtime hardening in progress:** PR #44 adds a bounded, read-only reader for files in the public Pechoty repository. The reader now enforces a path allowlist (`README.md`, `worker/`, `tests/`, `docs/operating-model/`) and has no repository write or code execution permission. Tavily search is blocked unless free quota and disabled paid overage are both explicitly confirmed; defaults remain closed. Image generation and audio transcription remain unimplemented. Migration `0022` is not applied to production.
- **11D — integrated as code:** PR #43 adds the agent-to-tool capability matrix and PR #46 adds the reusable production pipeline engine; both are merged into `main`. The matrix is role-level eligibility only; D1 grants, provider readiness and actual execution are checked separately. The pipeline engine reuses the existing durable task queue and dependency graph. Migration `0024` is present in `main` but has not been applied to production D1.
- **11B — blocked:** QwenCloud requires account-level confirmation of the exact model, region, free quota, expiry and overage controls, followed by secure credential setup. No key is requested or stored in this phase.
- **11E — manual evaluation only:** Teamily AI has no verified supported API/connector contract for this Worker; it is not a live integration.
- **11F — integrated:** PR #45 is merged into `main`. It adds daily local request counters, duration and provider-reported token totals with a 30-day operator view. Missing token usage remains unknown. It does not estimate cost or remaining quota; migration `0023` is not applied to production and no Worker deployment has occurred.
- **11G — isolated CI/runtime validation passed:** PR #46 integrated the reusable pipeline engine (98 repository tests and Worker build check); PR #47 hardened concurrent idempotency and passed 99 tests; PR #48 added direct Node runtime tests for the pipeline handler and passed the runtime suite plus repository validation. PR #49 added repository allowlist and Tavily free-only regression tests; its PR CI and post-merge `main` CI passed. These are isolated CI/runtime evidence only; authenticated production smoke tests, production D1 migrations and production deployment remain pending separate backup verification and explicit approval.

## 11D — reusable production pipeline engine (integrated as code)

The implementation reuses the existing `tasks`, `task_runs` and `task_dependencies` dispatcher. It does not create a second queue or execute provider calls when a pipeline is created.

- Migration `0024_reusable_production_pipelines` stores versioned templates, run metadata and ordered step-to-task links.
- Initial templates: website delivery, video production, image package, marketing campaign and commercial service.
- Starting a run creates ordinary pending tasks for the existing 12-agent roster and explicit predecessor dependencies. It fails closed if a required agent is inactive or missing.
- Every task retains the existing bounded retries, leases, acceptance criteria, execution channel and independent/human verification workflow.
- A pipeline can enter human review only after every step is completed and independently verified. Founder approval/rejection is an internal review record only.
- The pipeline engine does not generate media, build/deploy websites, publish content, send messages, sign contracts or process payments. Templates describe preparation and handoff tasks only where the corresponding execution adapter is not implemented.
- Idempotency keys prevent duplicate run creation; task keys and the existing task dependency uniqueness protect stage creation.
- Migration `0024` is included in `main` but has not been applied to production D1. No Worker/Pages production deployment or provider call is part of this implementation.

## Limites operacionais e fronteira de produção

A migration `0024_reusable_production_pipelines` ainda **não foi aplicado** à base D1 de produção. A migration está no código da branch `main`, mas continua por aplicar à D1 de produção até existir backup verificado, validação completa e autorização específica do fundador.

O motor de pipelines **não executa** chamadas a fornecedores, geração de imagem/áudio/vídeo, publicação externa, envio de mensagens, contratos, pagamentos, deploy do Worker ou alterações à base de dados de produção. A criação de um pipeline apenas regista etapas como tarefas pendentes na fila existente; cada execução real depende dos adaptadores, permissões, quotas gratuitas confirmadas e aprovações humanas exigidas.

## Delivery sequence

11A (historical plan). The original registry covered Gemini, Groq and Workers AI. The active runtime has since retired Groq and now routes Gemini, Z.AI and OpenRouter; Workers AI remains gated off. Keep free-quota confirmations disabled until the Founder verifies the provider's actual free allowance. Do not add Qwen in this sub-phase.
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
- Qwen API credentials are not yet configured in this Worker.
- Provider-reported quotas and costs are not uniformly available through current integrations.
- Existing image/video/audio generation tools are not yet part of the Worker tool catalogue.
- This document does not claim that any new model, adapter, quota source or production pipeline is already enabled.


## 11C — media safety foundation (isolated code; adapters remain disabled)

The media safety boundary is implemented in `worker/media.js` and surfaced in the Mothership status response. It is deliberately not an image-generation or transcription adapter.

- Model candidates are recorded as `@cf/black-forest-labs/flux-1-schnell` and `@cf/openai/whisper`; no live model call is made.
- Readiness requires the Workers AI binding, an R2-compatible `MEDIA_BUCKET` binding, confirmed Free plan, free quota, explicit disabled paid overage, a dedicated media quota confirmation and a model-specific quota confirmation.
- Even when all configuration flags are true, the runtime returns `MEDIA_ADAPTER_NOT_IMPLEMENTED`. No provider call or media tool is activated by this foundation.
- The module validates prompt length, MIME allowlists, byte limits and file signatures before any storage write. Storage writes require an actual bucket binding and use private/no-store metadata.
- The existing role matrix continues to hide `image.generate` and `audio.transcribe`; no D1 migration or production binding change is included.
- CI tests cover fail-closed billing/quota gates, adapter-not-implemented state, prompt validation, file signatures, size/MIME rejection and storage failure handling.
- Authenticated upload and owner-checked private content retrieval are implemented in PR #54 and PR #55. Audio duration inspection, provider response normalization and actual image/audio adapters remain future work. No claim of operational media generation or transcription is made.


## Owned media asset boundary — PR #54 merged

The founder-only `media.manage` routes provide:
- `POST /api/admin/media-assets`: bounded raw binary upload with `X-Media-Kind` and idempotent `X-Request-Id`.
- `GET /api/admin/media-assets` and `GET /api/admin/media-assets/:id`: metadata scoped to the authenticated founder identity.
- `GET /api/admin/media-assets/:id/content`: private R2 object streaming after owner verification; no public object URL.
- Image/audio MIME allowlists, binary signature validation, bounded streaming reads, SHA-256 integrity, owner-scoped idempotency, private/no-store response metadata and security audit.
- A failed upload audit write quarantines the asset and does not return success. An idempotent retry checks for the persisted upload audit before reusing an asset; quarantined assets must be removed/reconciled, not reported as uploaded. Content reads are also audited.
- Migration `0025_owned_media_assets.sql` creates a separate metadata registry; it does not reuse the task-linked `documents` table.

**Not active in production:** migration 0025 is not applied, no `MEDIA_BUCKET` R2 binding is declared or verified, no production deployment was performed, and no real upload or provider call was made. Requests fail closed until the R2 binding and D1 migration are separately approved and configured. Image generation and transcription remain disabled; asset storage does not enable Workers AI adapters.

## 11C — Biblioteca multimédia no painel (PR #56 merged)

- A página Biblioteca multimédia está integrada no painel administrativo e é visível apenas para a sessão Founder.
- A interface chama os endpoints autenticados de listagem e upload; imagens são pré-visualizadas pelo endpoint privado de conteúdo e os ficheiros podem ser transferidos.
- A interface não cria URLs públicas e não publica nem envia ficheiros para serviços externos.
- A UI inclui reprodução de áudio e mantém a mesma chave de idempotência quando o utilizador repete o envio do mesmo ficheiro após uma falha; a chave muda quando o ficheiro/tipo muda ou quando o envio é concluído.
- PR #57 acrescentou identidade explícita do proprietário, idempotência estável em retries e reprodução de áudio; CI e Worker preview passaram.
- O commit de integração `d0e6c460fcb238f14c210075e65ebf8e9c84a12f` foi publicado em Cloudflare Pages produção e no Worker de produção. O deployment Worker `2b30558f-3576-4bb2-a0fe-d141ee256819` colocou a versão 162 a servir 100% do tráfego em 2026-12-15 21:16:44 UTC. Esta publicação não activou a biblioteca: a migration 0025 e o binding R2 continuam ausentes.
- Consulta read-only à D1 de produção confirmou que a tabela `media_assets` não existe e a migration 0025 não está registada. A API Cloudflare devolveu 403 ao listar buckets R2 e informou que R2 precisa de ser activado no Dashboard. Não existe binding MEDIA_BUCKET configurado/verificado. O módulo não está certificado para uploads reais em produção.
- R2 tem franquia gratuita de armazenamento/operações, mas cobra o uso acima dos limites. A documentação de limites de despesa lista Workers e Durable Objects, não R2; por isso, a regra 0 USD impede activar o produto sem controlo de custo suficiente e aprovação do Fundador.
- A biblioteca armazena ficheiros existentes; não gera imagens, não transcreve áudio e não substitui os adaptadores de media ainda não implementados.
- A validação com utilizadores reais ainda não está documentada. Não declarar o módulo pronto para clientes antes de concluir testes de interface, upload/recuperação em ambiente controlado, isolamento de proprietário, recuperação de falhas e validação de utilizadores.

O critério de fecho de qualquer fase segue agora o documento `docs/operating-model/product-delivery-standard.md`: fluxo completo, contratos, permissões, persistência, auditoria, falhas, testes, documentação e evidência. Um bloqueio de conta ou recurso externo deve continuar visível como bloqueio e não pode ser descrito como conclusão.

## 11C — contrato de remoção de activos e recuperação (PR #58 em validação)

- O endpoint DELETE de activo é Founder-only e owner-scoped.
- A remoção usa estados stored → quarantined → deleted, registo de pedido, remoção do objecto R2, persistência final e auditoria.
- Se R2 ou D1 falhar após a quarentena, a operação permanece recuperável por repetição do pedido; se a auditoria final falhar depois da remoção, o retry regista a reconciliação.
- A interface pede confirmação, distingue disponível/a remover/removido, permite repetir uma remoção pendente e não oferece download para activos em quarentena.
- O GET de listagem informa storage_ready com base nas operações R2 necessárias. A UI começa com upload desactivado e mantém upload/preview/remoção bloqueados quando o storage não está pronto ou quando a rota não pode ser autorizada.
- O contrato detalhado está em docs/operating-model/phase-11c-media-library-contract.md.
- Esta extensão está em validação CI/preview; não está integrada até o PR ser aprovado e merged.


### Tavily keyless policy clarification — 21-12-2026

The hosted Tavily documentation confirms that Search and Extract can be used without an account/API key within a fair-use rate limit. This is distinct from the account API key, which has a monthly credit allowance and must remain gated by the explicit free-quota and no-overage flags. The Worker sends `X-Tavily-Access-Mode: keyless` first and only retries with the account key after a quota/rate-limit response and both flags are true.

Official sources: [Tavily CLI authentication and keyless Search/Extract](https://docs.tavily.com/documentation/tavily-cli), [Tavily integration overview](https://docs.tavily.com/documentation/integrations/overview).
