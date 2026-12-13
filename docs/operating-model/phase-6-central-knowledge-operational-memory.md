# Fase 6 — Inteligência central e conhecimento empresarial

**Objectivo:** transformar o conhecimento já existente na D1 numa fonte de verdade governada, versionada e partilhada pela IA Mãe e pelos agentes, sem criar um segundo CRM, uma segunda base documental ou uma memória paralela às conversas e eventos históricos.

## Diagnóstico da base existente

A arquitectura já contém `knowledge_items`, a página Memória Empresarial, permissões `knowledge.read/write`, histórico de conversas, `task_runs`, `operational_events` e mensagens departamentais. Contudo, a leitura injectava os oito registos mais recentes sem estado de aprovação, validade, classificação ou pesquisa por relevância. A IA Mãe também não recebia esse conhecimento no chat nem na distribuição de objectivos. A Fase 6 evolui estes componentes; não os duplica.

## Arquitectura

1. **Base única:** a tabela `knowledge_items` existente recebe tipo, estado editorial, fonte, validade, etiquetas, versão, hash e metadados de revisão.
2. **Ciclo de vida:** todo o registo novo começa como `draft`; só o Fundador pode aprovar, rejeitar ou arquivar. Qualquer alteração ao conteúdo incrementa a versão e devolve o registo a `draft`.
3. **Histórico:** `knowledge_item_versions` preserva cada versão do conteúdo e metadados.
4. **Memória operacional:** `operational_memory` regista decisões, aprendizagens, resultados de tarefas, preferências e processos. Só entra no contexto dos agentes depois da aprovação do Fundador.
5. **Contexto comum:** a mesma recuperação é usada pela IA Mãe no chat, pela distribuição de objectivos e pela execução individual de tarefas.
6. **Recuperação determinística:** pesquisa lexical por título, etiquetas e conteúdo, com ponderação de títulos/tipos e limite de contexto. Não requer embeddings, vector database ou API paga.
7. **Isolamento:** agentes recebem apenas registos aprovados, dentro da validade e com acesso `company` ou do seu departamento. Registos `restricted` nunca entram no contexto automático. A IA Mãe pode consultar conhecimento departamental aprovado.
8. **Falha segura:** sem fonte aprovada aplicável, o agente declara a lacuna e pede validação. Não completa preços, serviços, políticas ou compromissos por inferência.

## Tipos de conhecimento

`company_profile`, `service`, `pricing`, `policy`, `sop`, `decision`, `market_research`, `customer_context`, `brand_guideline` e `general`.

## APIs

- `GET /api/admin/knowledge`: pesquisa e filtros por departamento, estado, tipo e texto.
- `POST /api/admin/knowledge`: cria rascunho e primeira versão.
- `PATCH /api/admin/knowledge/:id`: actualiza com controlo optimista de versão; invalida aprovação anterior.
- `POST /api/admin/knowledge/:id/review`: aprova, rejeita ou arquiva; apenas Founder.
- `GET /api/admin/knowledge/:id/versions`: consulta versões imutáveis; Founder consulta todos os âmbitos, enquanto operator/auditor consultam apenas registos `company`.
- `GET /api/admin/memory`: consulta a memória operacional.
- `POST /api/admin/memory`: cria memória como rascunho.
- `PATCH /api/admin/memory/:id`: cria nova versão, invalida a aprovação anterior e exige nova revisão.
- `POST /api/admin/memory/:id/review`: revisão apenas Founder.
- `GET /api/admin/memory/:id/versions`: consulta versões imutáveis; Founder consulta todos os âmbitos, enquanto operator/auditor consultam apenas registos `company`.

## Migração

Nova migração aditiva: `0011_central_knowledge_operational_memory.sql`.

- Não altera nem elimina registos históricos.
- Registos antigos ficam em `draft` por omissão; não são promovidos automaticamente. A versão histórica existente é preservada como snapshot de versão 1; a aprovação exige que o Fundador reveja e grave uma versão com hash de integridade.
- Cria tabelas de versões e memória operacional.
- Acrescenta `knowledge.approve`, concedida apenas ao Founder.
- A verificação `/health` passa a exigir o marcador da migração 0011.

A migração 0011 consta no ledger da D1 de produção em 13 Dec 2026 e as tabelas de conhecimento, versões e memória operacional existem na base de produção. A presença do esquema não significa que existam registos aprovados: a última consulta confirmou zero itens de conhecimento aprovados. O perfil inicial de empresa da Fase 7B está proposto como rascunho numa branch e ainda não foi aplicado.

## Critérios de aceitação

1. Criar conhecimento: registo em `draft`, versão 1, hash e snapshot criados.
2. Operator não consegue aprovar; Founder consegue aprovar, rejeitar e arquivar.
3. Editar conhecimento ou memória cria uma nova versão, preserva a anterior e devolve o registo a `draft`.
4. Histórico de versões é consultável na interface, sem permitir alteração dos snapshots.
5. Versão esperada desactualizada é recusada com HTTP 409.
6. Registos expirados, rejeitados, arquivados ou restritos não são injectados.
7. Agente não recebe conhecimento de outro departamento.
8. IA Mãe, orquestrador e executor recebem contexto aprovado e limitado.
9. Sem registos relevantes, o sistema declara ausência de fonte aprovada.
10. Conteúdo histórico não é automaticamente tratado como verdade aprovada.
11. A revisão confirma versão, hash e estado no mesmo UPDATE condicional para impedir aprovações concorrentes desactualizadas.
12. Testar permissões, integridade, idempotência, limites de contexto e regressão das rotas.

## Estado técnico verificado

- Código e interface integrados em `main` pelo PR #17.
- Migração 0011 validada numa D1 isolada de restauração: tabelas, backfill histórico, snapshots imutáveis, revisão condicional e permissões Founder-only.
- Worker `niculeseu-company-api`: o código de Fase 6 está presente no repositório e a D1 contém a migração correspondente. A versão actualmente publicada e a correspondência exacta entre bundle e SHA Git devem ser verificadas no momento de cada certificação.
- D1 de produção: migração 0011 registada e tabelas presentes. A última consulta confirmou que não há conhecimento aprovado. Não certificar CRUD, autorização e injecção de contexto apenas pela presença do esquema; manter testes HTTP autenticados como gate operacional.
- `admin_users` não tem atributo `department`; por isso, `operator` e `auditor` só podem ler conhecimento/memória com âmbito `company`. Acesso departamental por utilizador requer uma evolução explícita do modelo de identidade; não deve ser improvisado com base no nome do cargo.
- Os testes automatizados desta alteração de hardening serão executados pelo workflow de GitHub Actions adicionado nesta branch.

A Fase 6 tem o esquema aplicado em produção. A certificação funcional completa continua dependente de testes HTTP autenticados de CRUD, controlo de acesso, validade, versões, revisão Founder-only e injecção de contexto aprovado.
