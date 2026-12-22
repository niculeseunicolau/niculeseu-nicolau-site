# Fase 48 — CRM: deduplicação segura de leads

**Estado local:** implementado e coberto por testes Node, Python e SQLite.  
**Migração:** não necessária; usa as colunas existentes de leads e retenção.  
**Produção:** não alterada; sem escrita D1 nem deploy nesta fase.

## Problema corrigido

O formulário público e a ferramenta `crm.lead.create` inseriam leads directamente. O esquema tinha índices normais por email, mas não impedia duplicados do mesmo contacto e serviço durante a janela de retenção.

## Contrato novo

- Website e agentes usam `createOrReuseLead` no Worker.
- Uma única instrução `INSERT ... SELECT ... WHERE NOT EXISTS` cria o lead apenas quando não existe correspondência activa; a verificação e inserção pertencem à mesma instrução SQL.
- A correspondência usa email e serviço normalizados com `lower(trim(...))`.
- A janela usa `retention_until`; para registos antigos sem esse valor, aplica fallback de 30 dias a partir de `created_at`.
- Um pedido repetido durante a retenção reutiliza o registo existente e não altera mensagem, estado, origem ou prazo, nem cria nova tarefa SALES. Se e apenas se o novo pedido público trouxer aceitação explícita do aviso, o sistema actualiza os campos de consentimento e a versão do aviso; uma chamada de agente com consentimento `unknown` nunca revoga nem inventa consentimento.
- Um serviço diferente pode criar um lead distinto para o mesmo email.
- Depois de expirar a retenção, um novo pedido pode criar outro registo.
- O formulário público mantém `consent_status=granted` e a versão do aviso apenas depois de `privacy_notice_accepted=true`; uma aceitação explícita posterior também é registada num lead existente.
- Leads criados por agente ficam com `consent_status=unknown`; a criação interna não inventa consentimento do cliente.
- O agente recebe a referência do registo reutilizado e a indicação `duplicate=true`; a resposta pública de duplicado não devolve o ID existente.

## Limites

A deduplicação não funde mensagens nem actualiza automaticamente contactos existentes. A revisão comercial e o seguimento continuam a exigir tarefa interna e autorização humana antes de contacto externo. O módulo CRM ainda requer testes autenticados de ciclo completo, estados, retenção real e validação com utilizadores antes de certificação.

## Evidência local

- Node: 5 testes de `tests/crm-leads.runtime.test.mjs` aprovados.
- Python/SQLite: 4 testes em `tests/test_crm_lead_dedupe.py` aprovados, incluindo SQL executável, normalização, serviços distintos, retenção expirada e consentimento.
- Python: 4 testes de integração estática em `tests/test_phase48_crm_lead_dedupe.py` aprovados.
- Sem migração, escrita D1 de produção, contacto de clientes, envio de mensagens ou deploy.
