# Fase 8 — Verificação independente

**Estado:** implementação inicial em branch; ainda não publicada nem aplicada à produção.

## Implementado nesta branch
- Estado explícito de verificação por tarefa: `pending`, `passed`, `failed`, `needs_human_review`.
- Histórico em `task_verifications`, associado à tarefa e à execução.
- Verificador determinístico local, sem chamada a modelo/API paga.
- Critérios objectivos suportados: `required_fields`, `contains`, `min_length`, `max_length`, `valid_urls`, `citations_required`.
- Critérios em linguagem natural, vazios ou desconhecidos nunca são aprovados automaticamente: exigem revisão humana.
- Dispatcher e execução manual bloqueiam dependências que não tenham `completed + verification_status=passed`.
- Tarefas históricas não são certificadas retroactivamente; recebem `needs_human_review`.
- Permissão `tasks.verify` reservada ao papel founder, preparada para a revisão humana.

## Ainda por implementar antes de encerrar a fase
- Endpoint de revisão humana com validação de decisão, actor e evidência.
- Interface para o fundador consultar checks e aprovar/rejeitar com registo auditável.
- Estados de verificação apresentados na tabela de tarefas e métricas do painel.
- Verificador semântico independente por segundo agente, com proibição de auto-revisão e limites de custo.
- Schemas de critérios por tipo de entregável e validação completa das entradas.
- Testes de integração Worker, CI verde, preview, smoke test e migração validada em ambiente de produção.

## Segurança e compatibilidade
A migração não foi aplicada à produção. Não se deve fazer deploy enquanto o fluxo de revisão humana não estiver implementado e testado. Nenhuma tarefa histórica é marcada como aprovada sem evidência.
