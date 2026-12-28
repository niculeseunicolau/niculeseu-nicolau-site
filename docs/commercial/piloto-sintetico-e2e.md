# Pechoty Entertainment — Projecto-Piloto Sintético Ponta a Ponta

> **AVISO OBRIGATÓRIO:** Todos os nomes, emails, empresas e cenários abaixo são **DADOS SINTÉTICOS DE TESTE** criados apenas para demonstrar o fluxo operacional. **Não existem na base de produção, não representam clientes reais e não podem ser copiados para o CRM de produção.**

## Cenário Sintético
- **Empresa fictícia:** `Kwanza Exemplo Lda` (`[SINTÉTICO]`)
- **Contacto fictício:** `Ana Teste` (`ana.teste@example.invalid`)
- **Necessidade:** *"Precisamos organizar pedidos comerciais recebidos pelo website e redes sociais, evitar duplicados e preparar respostas iniciais padronizadas para revisão humana."*
- **Serviço pretendido:** `crm_qualificacao_leads`
- **Consentimento simulado:** `granted` (aviso `v1.0-teste`)

## Execução Demonstrada (Com Fornecedores Simulados / Custo 0 USD)

| Etapa | Responsável | Entrada / Acção | Resultado / Evidência | Estado |
|---|---|---|---|---|
| 1. Pedido | Utilizador/Fundador (teste) | Submete objectivo de piloto CRM para `Kwanza Exemplo Lda` | Pedido registado com `correlation_id` | Verificado em teste unitário/runtime |
| 2. Decomposição | `MOTHER` (IA Mãe) | Planeia tarefas dependentes (Pesquisa → Qualificação → Documento → Verificação) | Plano pendente de aprovação do Fundador | Verificado em teste |
| 3. Aprovação do plano | Fundador (teste) | Aprova `task_plan` em `human_approvals` | Tarefas desbloqueadas via `approval_integrity` | Verificado em teste |
| 4. Ferramenta autorizada | `SALES` | Executa `crm.lead.read` (exclui email/telefone) + `knowledge.search` | Registo persistido em `task_tool_executions` (simulado em teste local) | Verificado em teste |
| 5. Síntese pós-ferramenta | `SALES` | `buildToolResultSynthesisPrompt` usa resultados reais (com quebras de linha corrigidas) | Entregável JSON válido com qualificação e próximos passos | Verificado em teste |
| 6. Verificação | Verificador determinístico + `ANALYST` | Valida formato, critérios, ausência de invenção e ausência de acção externa | `verification_status='needs_human_review'` (sem auto-certificação) | Verificado em teste |
| 7. Registo no CRM | `worker/crm-enterprise.js` | `POST /api/admin/crm/leads/:id/convert` (idempotente) | Cria `crm_accounts`, `crm_contacts`, `crm_opportunities` (`value_status='unpriced'`), `crm_activities` sem apagar o lead original | Verificado em teste |
| 8. Proposta em rascunho | `SALES` | `POST /api/admin/crm/proposals` (`v1`, `draft`, `total_value_minor=NULL`) | Proposta criada; `external_sent=false` | Verificado em teste |
| 9. Revisão do Fundador | Fundador | Bloqueio server-side impede `operator` de aprovar preço, aceitar proposta ou exportar CRM | HTTP 403 para `operator`; HTTP 200 auditado para `founder` | Verificado em teste |

> Este piloto é prova **de lógica e contrato local com SQLite/mocks**, não prova chamada real a fornecedor de IA em produção nem contrato comercial real. O teste automatizado executável correspondente encontra-se em `tests/execution-guard.runtime.test.mjs` e `tests/crm-enterprise.runtime.test.mjs`.
