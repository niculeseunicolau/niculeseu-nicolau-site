# Fase 8 — Verificação independente

**Estado: FECHADA — entrega de implementação, testes automatizados, migrações e publicação concluídas em 14 Dez 2026.** O verificador semântico independente permanece desligado por omissão, como controlo de custos; a sua activação depende de quota gratuita confirmada e autorização explícita. O teste HTTP ponta-a-ponta no runtime público não foi executado nesta fase e não é declarado como concluído.

## Implementado e integrado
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
- Interface mostra estado, avaliador e evidência; apresenta Aprovar/Rejeitar apenas quando aguarda revisão humana.
- Eventos operacionais registam decisões humanas.
- PR #24 integrado na `main`; merge commit `0026ead21b9ee6c56a595d02bf3ef6b0d7cae4a7`.
- GitHub Actions do commit do PR terminou com sucesso.
- Worker actualizado no Cloudflare após o merge e novamente sincronizado com a `main` em 14 Dez 2026, através do endpoint de substituição apenas de conteúdo, preservando configuração, binding D1, Workers AI e segredos.
- Exportação SQL integral da D1 de produção concluída antes das alterações; bookmark de recuperação: `0000005e-00000000-00005140-6ec75694844ebff088e102d05334efe5`.
- Migrações `0015` e `0016` aplicadas à D1 de produção `niculeseu-company-crm`; ledger, coluna, tabela, três índices e permissão `founder/tasks.verify` confirmados.
- As 15 tarefas existentes ficaram em `needs_human_review`; nenhuma foi certificada automaticamente.

## Verificador independente implementado — activação protegida
- Implementado em `worker/index.js` como segunda avaliação separada, usando exclusivamente o binding Cloudflare Workers AI; não reutiliza o fornecedor do agente executor.
- Exige critérios de aceitação explícitos e verificáveis; sem critérios, sem binding, com feature flag desligada, limite diário atingido, resposta inválida ou timeout, o resultado fica em `needs_human_review`.
- Aprovação automática exige todos os critérios avaliados com evidência, `score >= 85`, `passed=true` e `critical_failure=false`. Falhas críticas ou critérios não cumpridos resultam em `failed`.
- Activação exige `INDEPENDENT_VERIFIER_ENABLED=true` e `INDEPENDENT_VERIFIER_DAILY_LIMIT` entre 1 e 10. Por segurança e controlo de custos, a feature permanece desligada por omissão; não foram activadas chamadas de modelo nem consumidos créditos.
- Smoke test integrado no runtime real do Worker para execução, falha, retry, revisão humana e bloqueio/libertação de dependências ainda não foi concluído.
- O bundle activo da Cloudflare foi novamente lido após o deployment `003d1b5b-c34d-4403-8078-6297c5126b82` (versão `3d3457f1-0145-4b95-8fea-1d19d71623a2`, 100% do tráfego) e contém a reserva de quota antes da chamada, a avaliação independente, cobertura integral dos critérios e validação do score. A configuração de produção e os quatro segredos mantiveram-se ligados.
- A consulta SQL de produção confirmou as migrações e o esquema; a tentativa de executar `PRAGMA integrity_check` pela API D1 foi recusada por autorização e não conta como teste de integridade concluído.
- A disponibilidade e a publicação do Worker foram confirmadas pela API Cloudflare; o endpoint `/health` existe no código, mas não foi possível executar um pedido HTTP externo de smoke test nesta sessão. Não se declara validação HTTP ponta-a-ponta.

## Auditoria dos nomes dos agentes
- Os 12 agentes activos têm códigos e nomes de apresentação distintos e consistentes na base de dados.
- As tabs Equipa, Tarefas, Formação e Mensagens obtêm os nomes da API/joins da tabela `agents`; não foi encontrada lista de nomes divergente hardcoded na interface.
- `agent_role_mappings.profile_key` identifica o perfil funcional legado, não é um nome alternativo do agente. Não foram feitas renomeações desnecessárias.

## Fecho da Fase 8
- GitHub Actions executou `python -m unittest discover -s tests -v`: **20 testes aprovados, 0 falhas** (incluindo 8 testes da Fase 8).
- O código da `main` foi publicado no Worker de produção; o deployment `003d1b5b-c34d-4403-8078-6297c5126b82` serve 100% do tráfego.
- A configuração, o binding D1 de produção, o binding Workers AI e os segredos existentes foram preservados.
- O verificador determinístico, a revisão humana exclusiva do Fundador, o histórico de evidências, os bloqueios por dependência e o verificador independente com limite diário estão implementados e publicados.
- A feature de avaliação semântica fica deliberadamente desligada até confirmação de quota gratuita e autorização expressa; não foram consumidos créditos de IA nesta fase.
- As 15 tarefas antigas permanecem em `needs_human_review` e exigem decisão humana individual; não houve certificação automática.
- O teste HTTP ponta-a-ponta no runtime público não foi executado e fica registado como verificação operacional posterior, sem falsa declaração de sucesso.

A entrega de implementação da Fase 8 está fechada. A activação do avaliador semântico e os testes HTTP externos são operações posteriores e condicionadas por quota e autorização.

## Segurança
- Exportação de produção concluída antes das migrações 0015/0016.
- Não activar consumo adicional de API/créditos sem quota gratuita disponível e configuração explícita.
- Acções externas, pagamentos, contratos e publicação continuam sujeitas a aprovação humana.
- Nenhuma entrega é certificada apenas porque um modelo devolveu texto.
