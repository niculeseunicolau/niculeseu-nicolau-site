# Fase 8 — Verificação independente

**Estado:** revisão determinística e humana implementadas nesta branch; ainda não publicadas nem aplicadas à produção.

## Implementado
- Estado explícito por tarefa: `pending`, `passed`, `failed`, `needs_human_review`.
- Histórico de verificações ligado à tarefa e à execução.
- Verificador determinístico local, sem chamada a modelo/API paga.
- Critérios objectivos: `required_fields`, `contains`, `min_length`, `max_length`, `valid_urls`, `citations_required`.
- Critérios livres, vazios ou desconhecidos exigem revisão humana; nunca são aprovados automaticamente.
- Falha determinística coloca a tarefa em `failed`, permite correcção e nova tentativa, e bloqueia tarefas dependentes.
- Dispatcher e execução manual exigem predecessoras `completed + passed`.
- Tarefas históricas recebem `needs_human_review`; não há certificação retroactiva.
- Endpoint `POST /api/admin/tasks/:id/verify`, exclusivo do papel `founder`, exige decisão e fundamentação, verifica estado/evidência e regista actor e hora.
- Revisão adiciona nova linha ao histórico; a evidência original não é sobrescrita.
- Revisão em batch e protecção contra dupla certificação da mesma execução.
- Interface mostra estado, avaliador e evidência; apresenta Aprovar/Rejeitar apenas quando aguarda revisão humana.
- Eventos operacionais registam decisões humanas.

## Ainda necessário para encerrar a fase
- Verificador semântico independente por segundo agente. Não foi ligado automaticamente a chamadas de modelo porque não há garantia de quota gratuita permanente nem autorização para consumir créditos.
- Testes integrados no runtime real do Worker, CI verde e validação das migrações 0015/0016 em preview.
- Smoke test de execução, falha, retry, revisão humana e bloqueio/libertação de dependências.
- Deploy do Worker e aplicação das migrações só depois dos testes e de autorização explícita de produção.

## Segurança
- Esta branch ainda não está publicada nem aplicada à produção.
- Acções externas, pagamentos, contratos e publicação continuam sujeitas a aprovação humana.
- Nenhuma entrega é certificada apenas porque um modelo devolveu texto.
