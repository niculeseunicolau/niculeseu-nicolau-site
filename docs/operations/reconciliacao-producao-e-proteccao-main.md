# Runbook de Reconciliação de Produção, Recuperação e Protecção de Branch

**Data:** 2026-12-28  
**Ambiente:** Pechoty Entertainment — `niculeseu-company-api`, `niculeseu-company-crm`, `niculeseu-nicolau-site`.  
**Nota de honestidade:** Este ambiente de engenharia não dispõe de `CLOUDFLARE_API_TOKEN` nem acesso à D1/Workers de produção. Nenhuma migração, alteração de segredos ou deploy foi executada aqui.

---

## 1. Diagnóstico e Estratégia de Recuperação (Auditado: 71 tarefas · 96 execuções · 0 `task_tool_executions`)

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
   - aplicar migrações `0043`–`0048` em preview e depois produção (após backup SQL verificado);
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

A verificação `gh api repos/niculeseunicolau/niculeseu-nicolau-site/branches/main/protection` devolveu HTTP 404 (`Branch not protected`).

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
1. Criar export SQL de `niculeseu-company-crm` e guardar cópia off-site verificada.
2. Confirmar que `wrangler` aponta para `niculeseu-company-crm-restore-20261217` (preview/teste) primeiro.
3. Aplicar sequencialmente as migrações pendentes confirmadas na ledger `d1_migrations` (`0043`, `0044`, `0045`, `0046`, `0047`, `0048`).
4. Validar contagens de tabelas existentes (`leads`, `agents`, `tasks`, `task_runs`, `client_workspaces`) antes e depois.
5. **Rollback (se necessário):**
   - `migrations/rollbacks/0048_enterprise_crm.down.sql` remove apenas as 7 novas tabelas CRM sem afectar `leads` ou `client_workspaces`.
   - `migrations/rollbacks/0047_reconcile_disabled_tool_grants.down.sql` remove apenas o marcador da ledger (não re-activa ferramentas bloqueadas por segurança).
   - Restaurar export SQL completo se ocorrer anomalia estrutural.
6. Publicar Worker `niculeseu-company-api` e Pages `niculeseu-nicolau-site`, validar `GET /health`, login MFA, `GET /api/admin/tasks/diagnostics` e `GET /api/admin/crm/summary`.
