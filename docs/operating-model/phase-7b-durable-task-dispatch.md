# Fase 7B — Dispatcher durável e execução controlada

**Estado:** migração 0013 aplicada em produção. Migração 0014, código do dispatcher, interface e Cron Trigger preparados numa branch isolada; ainda não publicados.

## Evidência de produção

- D1: migração 0013 registada em 13-12-2026.
- Perfil Pechoty: um registo, estado `draft`, versão 1, hash confirmado.
- Conhecimento aprovado: zero; a migração não aprova conteúdo.
- Ferramentas executadas: zero no momento da verificação.
- Worker de produção ainda não foi actualizado com o dispatcher desta branch.

## O que a migração 0014 acrescenta

- Dependências entre tarefas com restrição contra auto-dependência e duplicação.
- Critérios de aceitação guardados por tarefa.
- Tentativas limitadas, atraso entre retentativas e erro terminal.
- Lease de execução e identificação de quem reclamou a tarefa.
- Correlação de tarefas por objectivo e idempotência da criação de tarefas.
- Histórico de execução com número de tentativa, correlação e tipo de activação.

A migração é aditiva: não altera o estado nem elimina dados das tarefas existentes.

## Dispatcher proposto

- Cron Trigger de cinco em cinco minutos.
- Janela operacional: 07:00–23:00, fuso `Africa/Luanda`.
- Uma tarefa por ciclo, ordenada por prioridade e antiguidade.
- Só tarefas atribuídas a agentes activos e com dependências concluídas.
- Claim condicional para evitar execução concorrente da mesma tarefa.
- Recuperação de leases expiradas e retentativa limitada.
- Falhas de configuração ou de autorização classificadas como não repetíveis.
- Ferramentas continuam sujeitas ao catálogo e às permissões existentes.

## Limites

- O Cron Trigger não deve ser activado antes da publicação do Worker que contém o handler `scheduled`.
- A migração 0014 tem de ser aplicada antes do código que consulta as novas colunas.
- O sistema continua a executar cada tarefa com um agente atribuído. Handoffs entre agentes, revisão independente e decomposição iterativa são trabalho posterior.
- A janela horária não autoriza publicação, pagamentos, contratos, mensagens externas ou confirmações de reserva.
- Uma tarefa concluída significa que o Worker registou um entregável; não significa que uma acção externa tenha sido realizada.

## Sequência de activação

1. Executar os testes da migração 0014 numa base isolada com esquema equivalente ao de produção.
2. Validar sintaxe JavaScript e testes de regressão.
3. Publicar uma versão de preview com a D1 de preview e testar a execução de uma tarefa não sensível.
4. Confirmar retry, lease expirada, dependência pendente, falha permanente e idempotência.
5. Exportar a D1 de produção e registar bookmark de recuperação.
6. Aplicar 0014 em produção em transacção/batch.
7. Publicar o Worker e activar Cron Trigger.
8. Verificar `/health`, logs, estados D1 e execução real de tarefa.
9. Só depois certificar a Fase 7B como operacional.

## Critérios de aceitação

- Nenhuma tarefa é executada duas vezes em paralelo.
- Nenhuma tarefa dependente inicia antes das suas predecessoras.
- Cada tentativa tem run ID, número, correlação, agente, provider e estado.
- Tarefas interrompidas recuperam-se após expirar o lease.
- Erros permanentes não entram em ciclos de repetição.
- A operação automática respeita a janela Luanda e não activa ferramentas sensíveis.
- O painel apresenta tentativas, dependências pendentes e último erro.
- Não há certificação baseada apenas na presença de código ou de um Cron Trigger.
