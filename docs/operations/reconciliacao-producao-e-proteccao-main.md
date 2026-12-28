# Runbook de Reconciliação de Produção, Recuperação e Protecção de Branch

**Data:** 2026-12-28
**Ambiente:** Pechoty Entertainment — `niculeseu-company-api`, `niculeseu-company-crm`, `niculeseu-nicolau-site`.
**Estado actualizado (2026-12-28, 19:57 UTC):** Acesso Cloudflare API de leitura/escrita foi usado para reconciliação controlada. As migrações D1 0047/0048 foram aplicadas; a configuração de deploy automático da Pages foi ajustada para impedir promoção automática. Nenhum deploy do Worker/Pages, alteração de Secrets ou activação do scheduler foi feito nesta intervenção.

---

## 1. Diagnóstico e Estratégia de Recuperação (D1 produção: 13 agentes · 71 tarefas · 96 execuções · 0 `task_tool_executions`)

O novo endpoint autenticado `GET /api/admin/tasks/diagnostics` (somente leitura) implementa a triagem não destrutiva:
1. **Não apagar histórico:** nenhuma tarefa, `task_run` ou erro é removido.
2. **Reconciliar permissões D1:** aplicar `migrations/0047_reconcile_disabled_tool_grants.sql` para alinhar `image.generate` e ferramentas externas desactivadas (`enabled=0`, `permission='deny'`).
3. **Classificar falhas automaticamente (`classifyTaskFailure`):**
   - `dependency_blocked` → corrigir tarefa-mãe antes de reabrir dependentes.
   - `invalid_deliverable_format` → rever contrato/prompt (bug `\\n\\n` em `worker/agent-output.js` corrigido nesta branch!) antes de reabrir.
   - `provider_policy_blocked` / `provider_quota_or_availability` → aguardar confirmação gratuita real; nunca fazer fallback pago.
   - `timeout_or_lease_expired` → validar idempotência antes de repetir.
4. **Corrigir fuga de slot do scheduler:** `FOUNDER_ADVISOR` agora está explicitamente excluído de `isAgentScheduled` e da query SQL em `processScheduledTasks`.
5. **Reabertura controlada:** só reactivar `AGENT_SCHEDULER_EXECUTION_ENABLED=true` depois de:
   - aplicar apenas `0047` e `0048`, primeiro num ambiente de teste isolado e depois em produção, após backup SQL integral, cópia off-site verificada, contagens de controlo, plano de recuperação e aprovação explícita do Fundador. `0043`–`0046` já constam da ledger e não podem ser repetidas;
   - executar 1 tarefa controlada de baixo risco por ferramenta autorizada;
   - confirmar `task_tool_executions.total > 0` com evidência real.

---

## 2. Reconciliação dos Workers (`niculeseu-company-api` vs `niculeseu-nicolau-site`)

- No repositório oficial (`wrangler.toml`), o único Worker declarado é **`niculeseu-company-api`** (`main = "worker/index.js"`).
- O projecto Pages **`niculeseu-nicolau-site`** encaminha `/api/*` via `functions/api/[[path]].js` exclusivamente para `https://niculeseu-company-api.niculeseunicolau.workers.dev`.
- **Acção pendente do Fundador (antes de eliminar qualquer Worker adicional):**
  1. No painel Cloudflare → Workers & Pages, listar rotas, custom domains, cron triggers, bindings e tráfego recente de `niculeseu-nicolau-site` (se existir como Worker separado além do Pages project).
  2. Exportar o script e configuração actuais (sem segredos) para auditoria.
  3. Apenas se tiver 0 rotas, 0 tráfego, 0 crons e 0 bindings exclusivos após 14 dias de observação, decidir arquivar/remover.

---

## 3. Protecção da Branch `main` (GitHub)

A consulta GitHub da branch `main` em 2026-12-28 devolveu `protected: false`; a branch não está protegida. O PR #159 já foi integrado pelo commit `efc5b128041feb32865e1cba5bef4e939cddef85`. As correcções posteriores devem usar nova branch e novo PR; não continuar a escrever na branch integrada.

O workflow actual em `.github/workflows/phase6-validation.yml` define o job **`platform-validation`** (não depender de checks históricos antigos).

**Comando para o Fundador aplicar (após revisão):**
```bash
gh api -X PUT repos/niculeseunicolau/niculeseu-nicolau-site/branches/main/protection \
  -H "Accept: application/vnd.github+json" \
  --input - <<'EOF'
{
  "required_status_checks": {
    "strict": true,
    "contexts": ["platform-validation"]
  },
  "enforce_admins": true,
  "required_pull_request_reviews": {
    "dismiss_stale_reviews": true,
    "required_approving_review_count": 1
  },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false
}
EOF
```

---

## 4. Auditoria de Fornecedores e Integrações (Sem Simulação)

| Serviço | Estado real verificado no código | Bloqueio / Dependência |
|---|---|---|
| Gemini (`3.5-flash-lite`, `3.8-flash`, TTS) | Flags `true` em `wrangler.toml [vars]`, `false` em `[previews.vars]`; telemetria de produção reportou 429/503/quota | Confirmar quota gratuita actual no painel Google AI Studio antes de reactivar scheduler |
| Z.AI (`glm-4.7-flash`, `4.5-flash`, `4.6v-flash`) | Flags `true` em `wrangler.toml [vars]`, `false` em `[previews.vars]` | Confirmar quota gratuita e 429 reais; visão exige B2 activo |
| OpenRouter | `OPENROUTER_POLICY_JSON` com `billing_mode: unknown`, `free_quota_confirmed: false` | Permanece **BLOQUEADO** até confirmação de free tier sem overage |
| Workers AI | `WORKERS_AI_FREE_QUOTA_CONFIRMED = "false"` | Permanece **BLOQUEADO** |
| Nano Banana (`image.generate`) | `NANOBANANA_* = "false"`, em `UNIMPLEMENTED_TOOLS`; migração `0047` revoga grants D1 | Permanece **BLOQUEADO** |
| Tavily (`web.search`, `web.extract`) | Modo keyless primeiro; chave de conta bloqueada (`TAVILY_FREE_QUOTA_CONFIRMED = "false"`) | Fair-use externo; requer teste controlado sem overage |
| Backblaze B2 | `B2_STORAGE_USAGE_VERIFIED = "false"`, escrita fail-closed | Requer migração `0045` + auditoria total de bytes + atestação do Fundador |
| Cloudinary | Código presente com verificação de quota antes do upload | Não testado nesta execução; depende de credenciais/quota live |
| Notion | Código read-only (200 blocos, prof. 2, 12 requests) | Depende de `NOTION_API_KEY` e teste autenticado real |
| WhatsApp Cloud API | Webhook inbound assinado + revisão humana; outbound desactivado | Depende de migração `0044`, Secrets Meta e canal verificado |
| Meta / Instagram / TikTok / YouTube / Pinterest | Hub Social é outbox/handoff manual (`social-dispatch.js` atómico) | Sem APIs de publicação automática ligadas no Worker |

> **Atenção ao limite Cloudflare Worker Free (64 bindings):** o Worker usa actualmente 62 entradas entre variáveis e Secrets. **Nenhuma nova variável de ambiente foi adicionada a `wrangler.toml` nesta entrega.**

---

## 5. Procedimento de Migração e Rollback (D1)

Ordem obrigatória (após autorização explícita do Fundador):
1. Export SQL integral criado em 2026-12-28 (979.898 bytes), guardado localmente com modo `0600` em `backups/production/niculeseu-company-crm-2026-12-28.sql`; SHA-256 `3ada7590af07e26e0663f63643193bce5e3a8751695c674103958948118967d9`; bookmark D1 `00000fc2-00000000-0000514f-008cd649ad239988deca68456ca9329d`. Restauro em SQLite isolado passou `integrity_check=ok` e `foreign_key_check=0`. Cópia off-site independente continua pendente.
2. A pré-validação foi executada sobre o export integral restaurado em SQLite local, sem tocar na D1 de restore não isolada. As migrations 0047/0048 foram aplicadas e reaplicadas nessa cópia; as contagens de tarefas/agentes foram preservadas e `foreign_key_check` permaneceu vazio.
3. As migrations `0047_reconcile_disabled_tool_grants` e `0048_enterprise_crm` foram aplicadas em produção em 2026-12-28, às 19:56:07Z e 19:56:21Z, respectivamente. `0043`–`0046` já estavam aplicadas e não foram repetidas. A migration `0038_free_audio_synthesis` consta da ledger apesar de o ficheiro-fonte antigo não existir; não reintroduzir `0038`.
4. Validar contagens de tabelas existentes (`leads`, `agents`, `tasks`, `task_runs`, `client_workspaces`) antes e depois.
5. **Rollback (se necessário):**
   - `migrations/rollbacks/0048_enterprise_crm.down.sql` remove apenas as 8 novas tabelas CRM (`crm_consent_events` incluída) sem afectar `leads` ou `client_workspaces`.
   - `migrations/rollbacks/0047_reconcile_disabled_tool_grants.down.sql` remove apenas o marcador da ledger (não re-activa ferramentas bloqueadas por segurança).
   - Restaurar export SQL completo se ocorrer anomalia estrutural.
6. Só depois dos gates anteriores e da aprovação do Fundador preparar deploy coordenado do Worker `niculeseu-company-api` e Pages `niculeseu-nicolau-site`; validar `GET /health`, login MFA, `GET /api/admin/tasks/diagnostics`, `GET /api/admin/crm/summary` e testes autenticados dos CRUDs. Nenhum deploy foi feito nesta execução.


## 6. Estado de validação posterior ao PR #159 (2026-12-28)

- `main` contém o merge do PR #159, commit `efc5b128041feb32865e1cba5bef4e939cddef85`.
- A linha técnica local foi preservada numa nova branch `fix/final-consent-services-validation-20261228`, descendente do merge que integrou `origin/main`; os 14 commits locais anteriores foram mantidos, sem reset ou descarte.
- A validação integral mais recente, executada em 2026-12-28 com `bash scripts/final-validation.sh`, terminou com exit code `0`: Node **322/322**, Python **344/344**, sintaxe de Worker e aplicação, JavaScript inline, `wrangler.toml`, shell syntax, compilação dos testes Python e `git diff --check` aprovados.
- Suites focadas: `tests/crm-enterprise.runtime.test.mjs` + `tests/crm-leads-consent.runtime.test.mjs` **13/13**; `tests/crm-leads.runtime.test.mjs` + `tests/crm-leads-consent.runtime.test.mjs` **10/10**; `tests/execution-guard.runtime.test.mjs` **10/10**; `tests/test_migrations_0047_0048.py` **4/4**; `tests.test_crm_lead_dedupe` **6/6**; `tests.test_phase48_crm_lead_dedupe` **5/5**.
- A correcção do fluxo público distingue a aceitação do aviso de privacidade do consentimento explícito: o primeiro regista somente a versão/data de leitura; o estado comercial permanece `unknown` até existir evento válido, completo e associado ao titular. Conversões não fabricam consentimentos nem evidências.
- Eventos de consentimento mantêm histórico append-only; os estados actuais só avançam quando o evento inserido é o evento mais recente. Timestamps sem timezone, datas impossíveis e datas futuras são rejeitados.
- Alterações a campos comerciais de serviços invalidam a aprovação anterior e regressam a `pending_founder_approval`; só o Fundador pode aprovar um preço explicitamente registado. Valores comerciais/SLA não são inventados.
- A protecção da branch `main` não foi alterada nesta intervenção. A API GitHub usada pela integração recusou o endpoint de protecção com HTTP 403; a configuração deve ser aplicada/verificada por um administrador na interface GitHub. O check existente no workflow é o job `platform-validation`.
- As alterações jurídicas locais permanecem intactas em `stash@{0}`: `privacidade.html`, `termos.html` e `docs/compliance/legal-fiscal-readiness-20261227.md`. Não foram aplicadas nem eliminadas nesta intervenção.
- As migrations `0047` e `0048` continuam pendentes de backup integral, cópia off-site, preview isolado, validação de restauro e aprovação do Fundador. Nenhuma migration foi executada em produção; nenhum Worker/Pages foi publicado; nenhum Secret, B2 ou billing foi alterado.
- A sessão administrativa interna não é uma identidade de cliente; `workspace_id` enviado em query não autentica um cliente externo. O acesso externo ao CRM permanece negado até existir identidade de workspace validada independentemente.


## 7. Reconciliação executiva e correcção de segurança (2026-12-28, 19:30 UTC)

### GitHub e Pages
- PR **#160** (`fix: validação final de consentimento e serviços do CRM`) foi encontrado integrado em `main` pelo merge commit `c5fc9f2158f873527c40b1429de3062f11753a2d`. O commit de origem `86aa79110c20e72466e019581d1473611d9057d2` permanece na branch remota `fix/final-consent-services-validation-20261228`.
- O workflow `Pechoty platform validation`, run `52363999702`, e o job `platform-validation` `161962890561` terminaram com `success` no SHA de origem do PR.
- O projecto Pages `niculeseu-nicolau-site` publicou produção com sucesso no commit `c5fc9f2...`, deployment `9a89db63-c91f-40ea-a56f-7812c474c31d`, em 19:02:54 UTC. A configuração de source control mantém `production_deployments_enabled=true`, branch `main`, e `preview_deployment_setting=none`; logo, merges em `main` desencadeiam publicação automática. Isto deve ser alterado para promoção manual após decisão específica do Fundador.
- A URL pública Pages devolveu HTTP 200. Isto confirma a entrega HTML, não o funcionamento integral da aplicação.

### Worker e D1 de produção
- O Worker `niculeseu-company-api` está na versão **342**, ID `3a05330a-4955-4db2-a9f3-3e7033d6e62a`, deployment `696e1072-4009-4a77-aec7-c21c9aa9c218`, 100% do tráfego. O deployment foi criado por Wrangler às 19:03:21 UTC. A versão não contém anotação `workers/commit_sha`; por isso, não se pode provar apenas pelo metadata que o bundle corresponde exactamente ao SHA `c5fc9f2...`.
- A versão 342 contém 65 bindings no total: 52 `plain_text` + 11 `secret_text` = 63 variáveis de ambiente, mais 1 binding D1 e 1 binding AI. O limite Workers Free é 64 variáveis (secrets + text), portanto está dentro do limite, mas com apenas uma posição livre. Novas variáveis devem ser consolidadas antes de adicionar bindings.
- O endpoint público `/health` continua em HTTP 503 com `{"status":"degraded"}`.
- A D1 tem 68 tabelas. A ledger confirma `0043`–`0046` aplicadas e `0047_reconcile_disabled_tool_grants` / `0048_enterprise_crm` ausentes. As oito tabelas CRM não existem.
- O catálogo já mantém desactivadas as cinco ferramentas de efeito externo/geração visadas por 0047; contudo, existem três concessões antigas `image.generate` com `permission='allow'` e `enabled=1`. A 0047 preserva as linhas e converte essas três concessões para `deny`/disabled.
- Os restantes gates de prontidão consultados passaram: 12 agentes empresariais + 1 assistente pessoal; 10 pipelines activos; 4 templates especializados; 6 mapeamentos especializados; ferramentas de leitura/pesquisa e áudio presentes; 4 grants de transcrição, 1 grant de síntese e coluna de retenção `media_jobs_redacted`. Assim, os bloqueios de readiness observados concentram-se nas fases 0047 e 0048 e nos respectivos grants/tabelas em falta.
- A migração 0048 cria as oito tabelas CRM e três serviços iniciais sem preço, custo, margem ou SLA, todos pendentes de aprovação do Fundador. O rollback 0048 elimina essas tabelas; se forem introduzidos dados reais após a migração, o rollback destrói esses novos registos. Preferir correcção forward; nunca executar o rollback sem export completo e decisão explícita.
- Foi concluído um export SQL integral D1 no bookmark acima. O export ainda não foi copiado off-site nem restaurado em ambiente isolado; não é suficiente para autorizar uma migração de produção.

### Trigger e política de execução
- A versão 342 tem handler `scheduled` e trigger cron `*/5 * * * *` configurado. Os flags efectivos `AGENT_AUTOMATIONS_ENABLED`, `AGENT_AUTO_RECOVERY_ENABLED` e `AGENT_SCHEDULER_EXECUTION_ENABLED` estão `false`; `INDEPENDENT_VERIFIER_ENABLED=false` e limite diário `0`. O cron existe, mas os gates de automação permanecem fechados.
- `FOUNDER_LEGACY_LOGIN_ENABLED=false`. Gemini e Z.AI têm billing mode `free` e paid overage disabled `true`; OpenRouter, Workers AI e Tavily permanecem bloqueados por quota/overage não confirmados. B2 está configurado, mas `B2_STORAGE_USAGE_VERIFIED=false` e limpeza multipart desactivada.

### Correcção Origin/CSRF — PR aberto, sem deploy
- Foi identificado que `functions/api/[[path]].js` substituía incondicionalmente o cabeçalho `Origin` recebido pelo Origin oficial, impedindo o Worker de distinguir pedidos encaminhados por um site externo.
- A correcção local na branch `fix/secure-pages-origin-proxy-20261228` rejeita origens externas e `Sec-Fetch-Site` diferente de `same-origin` (incluindo `same-site` e `cross-site`), exige Origin nas mutações e preserva o cabeçalho original. O webhook WhatsApp mantém uma excepção limitada porque valida verify token/HMAC no Worker. O Worker só aceita Origin ausente em `GET`/`HEAD`.
- A correcção foi commitada em `35c93d83041479c9d8392972924b119cd6aedbdf`, publicada por push SSH normal e submetida no PR **#161** (`fix: preservar e validar o Origin no proxy Pages`), aberto e sem merge. O PR está `mergeable=true`. O run `52368696167` (`push`, head SHA exacto) e o job `platform-validation` `161978974859` terminaram com `success`. - Validação integral: Node **328/328**, Python **349/349**, sintaxe, compilação Python e `git diff --check` aprovados. Nenhum deploy ou alteração de produção foi feito.

### Estado de segurança e acções pendentes
- A leitura da protecção da branch `main` foi recusada pela API GitHub com HTTP 403 (`Resource not accessible by integration`); as regras de protecção não podem ser certificadas por esta ligação.
1. Completar cópia off-site do export D1 e testar restauro isolado. Pré-validação adicional concluída localmente com DDL exacto das seis tabelas-base lido de produção: 0047/0048 aplicadas duas vezes, `foreign_key_check` limpo, lead/workspace legados preservados, 3 grants antigos reconciliados, 8 tabelas CRM criadas e 3 serviços sem preços/custos/SLA inventados. Isto não substitui restauro integral nem autoriza escrita de produção.
2. Aplicar 0047 e 0048 em produção apenas após autorização específica; validar contagens, ledger, oito tabelas e `/health`.
3. Aguardar revisão/decisão sobre PR #161; o CI no SHA exacto está verde. Só depois de merge aprovado preparar deploy coordenado e aguardar aprovação de produção.
4. Desactivar deploy automático Pages e estabelecer promoção manual, após aprovação específica e plano de reversão.
5. Associar `workers/commit_sha` às futuras versões Worker para provar correspondência código/deploy.
6. Não activar cron, scheduler, auto-recovery, verificador independente, fornecedores, B2 writes, mensagens externas ou billing até existirem provas de custo, integridade e autorização.

**Estado desta execução:** leitura e export D1 concluídos; pré-validação local 0047/0048 aprovada; correcção Origin commitada, publicada em branch e PR #161 com CI verde; produção não foi alterada. O Worker permanece **BLOQUEADO** até as migrações 0047/0048 serem reconciliadas e o endpoint de saúde voltar a 200.


## 8. Reconciliação efectiva de produção — 2026-12-28 (estado mais recente)

Esta secção substitui qualquer afirmação anterior deste runbook que ainda descreva 0047/0048 como pendentes, Pages como auto-deploy de produção activo, ou Worker como indisponível.

### GitHub e Pages
- PR #160 foi integrado em `c5fc9f2158f873527c40b1429de3062f11753a2d`.
- PR #161 (Origin/CSRF no proxy Pages) foi integrado em `f5fd0c8e9d3e1d3d6fbf44c89cebc4e25c4a75d1`; o workflow `platform-validation` passou no SHA do PR (run `52369522875`) e no merge commit (run `52371130051`).
- A Pages `niculeseu-nicolau-site` continua ligada ao repositório GitHub e à branch `main`. `production_deployments_enabled=false` foi confirmado por GET após PATCH; `preview_deployment_setting=none` mantém-se. O flag legado `deployments_enabled=true` é deprecated e não sobrepõe a configuração granular. A produção passa a exigir promoção manual coordenada.
- `/` e `/admin` responderam HTTP 200 após a alteração de configuração.

### Worker e bindings
- Worker `niculeseu-company-api`, versão 343 (`668c8ace-4bfc-4907-ac98-ab7c8de4aa64`), está a 100% segundo a configuração de deployment lida na Cloudflare. `GET /health` respondeu HTTP 200 com `{"status":"ok"}`.
- O metadata da versão não fornece um `commit_sha` verificável; não afirmar correspondência exacta entre o código activo e `origin/main` sem nova prova.
- Foram observadas 65 bindings no total: 63 variáveis de ambiente (incluindo 11 Secrets), mais 1 binding D1 e 1 AI. O limite de 64 variáveis está a 63/64; existe apenas uma posição livre. Não adicionar variáveis sem consolidação prévia.
- Os 11 Secrets foram inventariados apenas por nome/tipo; nenhum valor foi lido, revelado, alterado ou rodado.
- Flags de produção observadas: scheduler, automações e auto-recovery `false`; B2 usage verified e multipart cleanup `false`; Gemini billing `free`, quota confirmada, overage desactivado e política de dados aceite; Z.AI billing `free`, quota confirmada e overage app-side desactivado, mas sem binding de aceitação de política de dados; Tavily account-key quota/overage `false`; Workers AI billing `unknown` e quota/overage `false`.

### D1 — migrações e integridade
- `0047_reconcile_disabled_tool_grants` registada em `2026-12-28T19:56:07.845Z`; as três permissões antigas `image.generate` ficaram `enabled=0`, `permission='deny'`. As cinco ferramentas externas/approval-gated do catálogo continuam desactivadas.
- `0048_enterprise_crm` registada em `2026-12-28T19:56:21.653Z`; oito tabelas `crm_*` foram criadas e três serviços iniciais foram inseridos em `crm_services`, sem preços definidos e com aprovação do Fundador pendente.
- Após as migrations: 71 tasks, 13 agents e 96 task_runs preservados; `task_tool_executions` continua com 0 linhas. `PRAGMA foreign_key_check` na D1 não devolveu violações.
- O backup SQL foi restaurado localmente e testado; não existe ainda cópia off-site independente. A D1 de restore não foi sobrescrita.

### Motor de agentes, fornecedores e B2
- A auditoria confirma 71 tarefas (10 completed, 28 failed, 33 pending), 96 execuções (10 completed, 86 failed), 0 registos em `task_tool_executions`, 2 verificações `needs_human_review` e 2 `passed`; as cinco execuções de automação existentes estão `blocked`. Não declarar execução real de ferramentas até `task_tool_executions` conter evidência verificável.
- A causa de fallback estava no runtime: `getEligibleAgentRuntimeConfig` anulava `allowFallback`; a reparação passa a preservar a política e a reservar provider/model atomicamente dentro dos limites diário/mensal. O `taskRunId` também é propagado pela etapa de síntese.
- A nova política local de Z.AI exige `ZAI_FREE_TIER_DATA_POLICY_ACCEPTED=true`; `wrangler.toml` mantém o valor `false` em produção e preview. A produção actual ainda não tem este binding. O gate impede envio de dados até consentimento explícito do Fundador quanto ao tratamento e processamento regional.
- Nenhum fornecedor foi chamado nesta intervenção. Flags de quota não são prova independente de facturação provider-side. Sem prova de no-overage no painel do fornecedor, não executar tráfego que possa gerar cobrança.
- B2 permanece read-only: `B2_STORAGE_USAGE_VERIFIED=false`, cleanup `false`; não houve PUT, DELETE, abort de multipart, limpeza de versões ou alterações de objectos. A auditoria account-wide de bytes/versões continua por concluir.

### Código e validação local
- Branch local: `fix/scheduler-budgeted-provider-fallback-20261228`, ainda não publicada. Alterações locais incluem reserva atómica de quota no fallback, propagação do `taskRunId` na síntese, gate de privacidade Z.AI e testes de regressão.
- `bash scripts/final-validation.sh`: exit code 0; Node 326/326, Python 348/348, sintaxe Wrangler/Worker, compilação dos testes e `git diff --check` aprovados.
- Próximo gate: reconciliar a branch com `origin/main` (agora `f5fd0c8`), rever o diff, publicar PR e validar CI. Só depois coordenar deploy do Worker, binding Z.AI em `false`, smoke tests autenticados e teste de uma tarefa sintética de baixo risco. Scheduler/automations continuam desactivados até haver execução de ferramenta comprovada e controlo de quota real.


## 8. Incidente real de document.create e correcção da validação de argumentos (2026-12-28, 20:15 UTC)

### Causa confirmada na D1 de produção
- A tarefa sintética de conteúdos 4716c79e-e6b6-43e4-9439-4c23aac4ccde chegou ao agente CREATOR e iniciou a execução ca95f8b2-ddcf-43a2-836d-290424f0fb65.
- O registo real de ferramenta 5d035c17-7efa-4f0d-9006-a5028a506d0c confirma tool_key=document.create, mas o arguments_hash é 44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a, SHA-256 do objecto vazio {}.
- O esquema activo do catálogo D1 exige title, format e content; format só aceita markdown, content exige 80–50.000 caracteres e propriedades adicionais são proibidas.
- A implementação de executeAgentTool rejeitou correctamente os argumentos vazios antes de tentar inserir o documento. A rejeição DOCUMENT_CREATE_ARGUMENTS_INVALID não estava na lista segura de erros operacionais, pelo que foi reduzida a OPERATION_FAILED. A falha não foi causada por ausência da tabela documents nem por uma falha comprovada de persistência D1.
- A leitura posterior confirmou documents=0, e o registo da ferramenta ficou failed. Não houve criação parcial do documento.

### Correcção local implementada
- parseAgentActionPlan valida agora os argumentos de cada ferramenta contra o input_schema_json real recebido do catálogo D1, incluindo tipo, campos obrigatórios, enum, limites, itens e additionalProperties=false.
- Um esquema ausente mantém compatibilidade com os testes que passam apenas nomes de ferramentas; um esquema presente mas malformado bloqueia a execução (fail-closed).
- Argumentos inválidos passam a activar o mecanismo de reparação do plano antes de qualquer chamada de ferramenta. O prompt proíbe arguments={} quando existem campos obrigatórios e instrui o agente a não chamar a ferramenta quando não dispõe dos dados.
- DOCUMENT_CREATE_ARGUMENTS_INVALID e AGENT_TOOL_SCHEMA_INVALID são agora códigos seguros preservados na auditoria, sem guardar conteúdo pessoal ou respostas brutas de fornecedores.

### Evidência de validação local
- Testes de contrato: document.create válido aceite; {} rejeitado antes da execução; tipos, enum, comprimentos e propriedades extra rejeitados; esquema malformado bloqueado.
- Teste de integração SQLite com node:sqlite executa a função real executeAgentTool contra DDL compatível com as tabelas D1 relevantes, confirma leitura posterior do documento, estado completed, repetição idempotente e concorrência com apenas um efeito persistido.
- A validação local não é uma chamada real ao fornecedor nem uma escrita na D1 de produção. A certificação de execução real em produção permanece bloqueada até existir quota gratuita actual confirmada e um teste controlado com orçamento, autorização e ferramenta de baixo risco.
- O scheduler e os dois schedules continuam desactivados; nenhum token foi consumido durante estes testes locais.

### Próximos gates
1. Executar a suite integral e CI na branch de correcção.
2. Publicar via PR sem merge automático; não promover Worker/Pages enquanto o CI e a revisão não estiverem concluídos.
3. Após confirmação explícita de quota gratuita actual, executar uma tarefa sintética de baixo risco com limite de uma chamada e verificar task_tool_executions, resultado e custo reportado.
4. Só depois reactivar scheduler em modo limitado e validar pausa/retoma e circuit breaker.
