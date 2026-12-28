# Runbook de Reconciliação de Produção, Recuperação e Protecção de Branch

**Data:** 2026-12-28
**Ambiente:** Pechoty Entertainment — `niculeseu-company-api`, `niculeseu-company-crm`, `niculeseu-nicolau-site`.
**Nota de honestidade:** Este ambiente de engenharia não dispõe de `CLOUDFLARE_API_TOKEN` nem acesso à D1/Workers de produção. Nenhuma migração, alteração de segredos ou deploy foi executada aqui.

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
1. Criar export SQL completo de `niculeseu-company-crm`, guardar cópia off-site independente e testar a integridade/restauro antes de qualquer alteração. Nenhum backup foi criado ou verificado nesta execução.
2. Escolher uma D1 isolada de teste (há bases com sufixo `restore` na conta, mas o nome por si só não comprova que sejam previews válidos). Confirmar schema, dados sintéticos e capacidade de restauro antes de a usar.
3. A consulta directa à ledger em 2026-12-28 identificou exactamente `0047_reconcile_disabled_tool_grants` e `0048_enterprise_crm` como pendentes. `0043`–`0046` estão aplicadas; não as repetir. A migration `0038_free_audio_synthesis` consta da ledger da D1 apesar de o ficheiro-fonte antigo não existir no repositório; a reconciliação `0043_audio_synthesis_catalog_reconciliation` está aplicada e não se deve reintroduzir `0038`.
4. Validar contagens de tabelas existentes (`leads`, `agents`, `tasks`, `task_runs`, `client_workspaces`) antes e depois.
5. **Rollback (se necessário):**
   - `migrations/rollbacks/0048_enterprise_crm.down.sql` remove apenas as 8 novas tabelas CRM (`crm_consent_events` incluída) sem afectar `leads` ou `client_workspaces`.
   - `migrations/rollbacks/0047_reconcile_disabled_tool_grants.down.sql` remove apenas o marcador da ledger (não re-activa ferramentas bloqueadas por segurança).
   - Restaurar export SQL completo se ocorrer anomalia estrutural.
6. Só depois dos gates anteriores e da aprovação do Fundador preparar deploy coordenado do Worker `niculeseu-company-api` e Pages `niculeseu-nicolau-site`; validar `GET /health`, login MFA, `GET /api/admin/tasks/diagnostics`, `GET /api/admin/crm/summary` e testes autenticados dos CRUDs. Nenhum deploy foi feito nesta execução.
\n\n## 6. Estado de validação posterior ao PR #159 (2026-12-28)\n\n- `main` contém o merge do PR #159, commit `efc5b128041feb32865e1cba5bef4e939cddef85`; o workflow `Pechoty platform validation` associado terminou com sucesso.\n- A branch `main` não tem branch protection activa (`protected: false`). Aplicar o procedimento da secção 3 com conta/admin GitHub apropriado.\n- A nova linha de correcções locais está isolada em `feat/p0-execution-crm-hardening-20261228`; não efectuar push/merge/deploy até a validação integral e revisão.\n- Testes específicos já executados nesta linha local: `tests/execution-guard.runtime.test.mjs` 10/10; `tests/crm-enterprise.runtime.test.mjs` 8/8; `tests.test_migrations_0047_0048` 4/4. A suite integral `scripts/final-validation.sh` ainda tem de ser repetida no último estado.\n- A alteração de `0048` acrescenta `crm_consent_events`, elevando o CRM a oito tabelas novas. A migração permanece pendente e só deve ser aplicada após backup/preview/aprovação.\n- O isolamento multi-tenant externo continua bloqueado: a sessão administrativa actual só identifica equipa interna; `workspace_id` na query é filtro operacional para Founder/Operator/Auditor, não autenticação de cliente.\n
