# Fase 8 — Verificação independente

**Estado:** revisão determinística e humana implementadas; migrações 0015/0016 aplicadas e verificadas na D1 isolada de preview; código não publicado nem aplicado à produção.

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
- Tarefas históricas sem linha em `task_verifications` podem ser revistas a partir da entrega guardada e dos critérios existentes; entregas vazias não podem ser certificadas.
- Revisão adiciona nova linha ao histórico; a evidência original não é sobrescrita.
- Revisão em batch e protecção contra dupla certificação da mesma execução.
- Migrações 0015/0016 executadas na D1 isolada de preview; esquema, permissões e histórico confirmados.
- Smoke test SQL confirmou a revisão em batch e bloqueou a segunda certificação da mesma execução; os registos temporários de teste foram removidos.
- CI GitHub Actions passou (19 testes) no commit `58951c2c7c096662aaf1582d2f68a96f06f7bcc6`.
- Interface mostra estado, avaliador e evidência; apresenta Aprovar/Rejeitar apenas quando aguarda revisão humana.
- Eventos operacionais registam decisões humanas.

## Auditoria dos nomes dos agentes
- Os 12 agentes activos têm códigos e nomes de apresentação distintos e consistentes na base de dados.
- As tabs Equipa, Tarefas, Formação e Mensagens obtêm os nomes da API/joins da tabela `agents`; não foi encontrada lista de nomes divergente hardcoded na interface.
- `agent_role_mappings.profile_key` identifica o perfil funcional legado, não é um nome alternativo do agente. Não foram feitas renomeações desnecessárias.

## Ainda necessário para encerrar a fase
- Verificador semântico independente por segundo agente. Não foi ligado automaticamente a chamadas de modelo porque não há garantia de quota gratuita permanente nem autorização para consumir créditos.
- Smoke test integrado no runtime real do Worker para execução, retry, revisão humana e dependências; a validação de esquema e SQL já passou em preview.
- Smoke test de execução, falha, retry, revisão humana e bloqueio/libertação de dependências.
- Deploy do Worker e aplicação das migrações só depois dos testes e de autorização explícita de produção.

## Segurança
- Esta branch ainda não está publicada nem aplicada à produção.
- Acções externas, pagamentos, contratos e publicação continuam sujeitas a aprovação humana.
- Nenhuma entrega é certificada apenas porque um modelo devolveu texto.
