# P0 — Hardening de erros e executor de ferramentas

Data: 2026-12-22
Estado: implementado e validado localmente; ainda não integrado nem publicado.

## Alterações

- Introduzido `summarizeOperationalError`, com lista de códigos operacionais permitidos e classificação genérica para mensagens desconhecidas, timeouts, falhas de rede, referências de runtime e HTTP de fornecedores.
- Aplicada a sanitização aos registos e respostas revistos do executor de tarefas, execuções de ferramentas, verificação independente, saúde de fornecedores, automação, media, Notion, pipelines e rotas de atendimento/CRM.
- `pipelines.js` recebe o sanitizador por injecção de dependência, preservando o loader isolado usado pelos testes.
- Exportado `executeAgentTool` para permitir teste directo do executor real sem chamar fornecedores ou alterar a D1 de produção.
- Criados testes de execução `document.create`, repetição idempotente, rejeição de argumentos divergentes, sanitização de mensagens e falha de pipeline sem exposição de dados privados.

## Evidência local

- Node: 294 testes, 294 aprovados, 0 falhas.
- Python: 329 testes, 329 aprovados, 0 falhas.
- `node --check` em todos os `worker/*.js` e `app.js`: aprovado.
- `bash -n scripts/final-validation.sh`: aprovado.
- `git diff --check`: aprovado.
- Teste isolado do executor: documento criado uma vez; chamada repetida reutilizou o resultado; argumentos diferentes com a mesma chave foram rejeitados.
- Cópia de segurança da árvore de trabalho: `backups/production/phase4b-local-safety/working-tree-20261222T2223Z/`; hashes registados no terminal e arquivo TAR verificado.

## Limites e pendências não declaradas como concluídas

- O teste do executor usa D1 simulada isolada. Não é prova de execução real na D1/Worker de produção.
- Não foram reprocessadas tarefas históricas, nem alterados registos de produção.
- A reconciliação PCA/identidade ainda requer validação ponta-a-ponta com a sessão MFA real e perfis segregados.
- O modelo comercial/knowledge oficial, percurso lead→contrato→entrega→aceitação→financeiro, UI executiva, marketplace/RH, notificações/mapas, MCP e integrações sociais ainda não estão certificados.
- Não foi feito deploy, migração, alteração de secrets, configuração de fornecedores, publicação ou activação de automações.

## Decisão

Este checkpoint fecha apenas a parcela local de sanitização de erros e demonstração isolada do executor. Não autoriza anúncio de prontidão operacional nem substitui a validação de produção, E2E, red team, rollback e aprovação do Fundador.

## Concorrência e fencing de leases de ferramentas

A revisão adicional identificou uma janela de corrida ao recuperar execuções de ferramentas com lease expirado: dois workers podiam observar simultaneamente o lease expirado e ambos mudar a mesma execução para `running`, sem compare-and-swap. Isso podia duplicar efeitos internos em caso de concorrência.

Correcção local:

- Recuperação de execução falhada/expirada usa `UPDATE ... WHERE` condicional e só o worker que altera exactamente uma linha pode avançar.
- Finalização com sucesso exige que o lease continue a pertencer ao worker; um worker antigo não pode marcar como concluída uma execução já recuperada por outro.
- Falha de execução só é persistida enquanto o worker ainda detém o lease, evitando que um worker antigo sobrescreva o resultado do novo.
- `document.create` condiciona a gravação e finalização ao lease activo, em batch D1.
- Teste concorrente simula dois workers a recuperar o mesmo lease expirado; apenas um executa a ferramenta.

Validação focada: 3/3 testes de execução de ferramentas aprovados. A prova é feita com D1 simulada; não foi injectada concorrência artificial na D1 de produção.

## 2026-12-22 — revisão das permissões de estado das tarefas

A auditoria da rota `PATCH /api/admin/tasks/:id` identificou que a permissão geral `tasks.update`, atribuída também a operadores, permitia alterar directamente o estado de uma tarefa para `completed`. Esse caminho não passava pelo endpoint de verificação humana (`/verify`) e podia contornar o controlo de aceitação.

Correcção local aplicada:
- alterações manuais de estado nesta rota passam a exigir sessão Founder;
- `completed` é recusado com `TASK_COMPLETION_REQUIRES_VERIFICATION`; a conclusão continua dependente do fluxo de execução/verificação;
- a actualização usa comparação do estado previamente lido (`WHERE status=?`) para evitar sobrescrever uma alteração concorrente;
- foi acrescentado teste de regressão em `tests/test_phase3_auth_governance.py`.

Validação local após a correcção: 295 testes Node passaram; 333 testes Python passaram; `node --check` em todos os ficheiros `worker/*.js`, `node --check app.js`, `bash -n scripts/final-validation.sh` e `git diff --check` passaram. Estes testes não substituem teste E2E autenticado em produção.
