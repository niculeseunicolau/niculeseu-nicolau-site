# Fase 7B — Dispatcher durável e execução controlada

**Estado:** infraestrutura publicada em produção; certificação operacional pendente da primeira execução agendada verificada.

## Evidência de produção

- D1 de produção: migrações `0013_founder_reviewable_company_knowledge` e `0014_durable_task_dispatch` registadas e verificadas.
- Antes da migração 0014: export SQL completo da D1 concluído; bookmark de recuperação registado.
- Migração 0014: aplicada em produção; colunas de tarefas e execuções e tabela de dependências verificadas.
- Worker `niculeseu-company-api`: versão publicada com handlers `fetch` e `scheduled`.
- Cron Trigger: `*/5 * * * *`, confirmado pela API de Cloudflare.
- Snapshot histórico de bindings: `ADMIN_TOKEN`, `GEMINI_API_KEY` e `TAVILY_API_KEY` foram descritos como presentes nessa execução; não inferir a presença actual sem consulta ao ambiente. `GROQ_API_KEY` foi retirado da configuração activa; os valores de Secrets nunca são expostos.
- CI: testes de sintaxe, migração, dependências, timestamp de lease, contexto de handoff e contratos de execução aprovados.
- Fila: tarefas pendentes existentes preservadas; cinco dependências explícitas ligam a pesquisa à validação, análise, recomendações e consolidação.
- Execuções de ferramentas: zero na última leitura. A primeira execução agendada ainda não foi observada.
- Perfil Pechoty: permanece em estado `draft`; não há conhecimento aprovado automaticamente.

## O que a migração 0014 acrescenta

- Dependências entre tarefas, com restrição contra auto-dependência e duplicação.
- Critérios de aceitação por tarefa.
- Tentativas limitadas, atraso entre retentativas e erro terminal.
- Lease de execução e identificação de quem reclamou a tarefa.
- Correlação de tarefas por objectivo e chave de idempotência.
- Histórico de execução com número de tentativa, correlação e tipo de activação.

A migração é aditiva: preserva as tarefas e os registos existentes.

## Dispatcher publicado

- Cron Trigger de cinco em cinco minutos.
- Janela operacional: 07:00–23:00, fuso `Africa/Luanda`.
- Uma tarefa por ciclo, ordenada por prioridade e antiguidade.
- Só tarefas atribuídas a agentes activos e com dependências concluídas.
- Claim condicional para impedir duas execuções concorrentes da mesma tarefa.
- Resultados concluídos das tarefas predecessoras são incluídos no contexto do agente seguinte.
- Retentativas limitadas e recuperação de leases expiradas.
- Timestamps de lease e disponibilidade em UTC ISO 8601 consistente.
- Falhas permanentes de configuração ou autorização não entram em ciclo de repetição.
- Ferramentas continuam sujeitas ao catálogo e às permissões existentes.

## Limites e segurança

- Uma tarefa concluída significa que o Worker registou um entregável; não significa que uma acção externa tenha sido realizada.
- O dispatcher não publica conteúdos, não envia mensagens, não paga, não confirma reservas e não altera contratos.
- A criação de leads só é permitida quando a tarefa contém dados explícitos; não foram criados leads de teste.
- A tarefa sem agente atribuído permanece pendente e é ignorada pelo dispatcher.
- O perfil da empresa continua em rascunho; não foi promovido automaticamente a conhecimento aprovado.
- Logs e traces de Workers não estão activados; os eventos operacionais e execuções são registados na D1.

## Verificações ainda necessárias para certificação

1. Confirmar uma execução agendada real de SCOUT com Tavily, com URLs e fontes devolvidas.
2. Confirmar a criação de registo em `task_runs` e `task_tool_executions`.
3. Confirmar que a tarefa seguinte só inicia após conclusão da predecessora e recebe o respectivo entregável.
4. Testar uma falha transitória, o atraso de retentativa e o limite máximo de tentativas.
5. Testar uma lease expirada e confirmar recuperação sem duplicar a execução.
6. Confirmar o endpoint `/health` na origem pública; a ferramenta de consulta web não conseguiu aceder ao endpoint durante esta sessão.
7. Confirmar os resultados no painel administrativo.

**Critério de encerramento:** não declarar a Fase 7B operacionalmente certificada até existir pelo menos uma execução real agendada, com resultado e registos auditáveis. A Fase 7A também permanece não certificada enquanto não existir execução real de ferramenta e pesquisa Tavily concluída.
