# Fase 8 — Verificação independente

**Estado:** código integrado na `main` pelo PR #24 e Worker actualizado no Cloudflare. A Fase 8 NÃO está certificada como operacional em produção: as migrações 0015/0016 ainda não foram aplicadas à D1 de produção, o verificador semântico independente por segundo agente não está implementado e o smoke test integrado do runtime não foi concluído.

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
- Cloudflare confirmou nova versão do Worker após o merge.
- Migrações 0015/0016, tabela, índices e permissão do fundador foram verificadas na D1 isolada `restore-test`.

## Bloqueios de produção — não considerar a fase operacional
- A D1 de produção `niculeseu-company-crm` não contém os registos das migrações 0015/0016 e não contém a tabela `task_verifications` nem os índices correspondentes. O Worker actualizado e a base de dados estão, portanto, fora de sincronização para as rotas/consultas da Fase 8.
- Verificador semântico independente por segundo agente ainda não implementado. A implementação actual é determinística + revisão humana.
- Smoke test integrado no runtime real do Worker para execução, falha, retry, revisão humana e bloqueio/libertação de dependências ainda não foi concluído.
- Não foram aplicadas migrações à D1 de produção durante esta validação.

## Auditoria dos nomes dos agentes
- Os 12 agentes activos têm códigos e nomes de apresentação distintos e consistentes na base de dados.
- As tabs Equipa, Tarefas, Formação e Mensagens obtêm os nomes da API/joins da tabela `agents`; não foi encontrada lista de nomes divergente hardcoded na interface.
- `agent_role_mappings.profile_key` identifica o perfil funcional legado, não é um nome alternativo do agente. Não foram feitas renomeações desnecessárias.

## Próximas acções obrigatórias
1. Fazer backup/exportação verificável da D1 de produção e registar o ponto de recuperação.
2. Validar e aplicar 0015/0016 na D1 de produção, sem repetir migrações legadas.
3. Implementar o verificador semântico independente com limites de quota/custo e comportamento fail-closed.
4. Executar smoke tests no Worker e confirmar dependências, revisão, retries e trilho de auditoria.
5. Confirmar o estado final de Pages, Worker e D1 antes de declarar a Fase 8 operacional.

## Segurança
- Não executar migrações de produção sem backup e autorização explícita.
- Não activar consumo de API/créditos sem quota gratuita disponível e configuração explícita.
- Acções externas, pagamentos, contratos e publicação continuam sujeitas a aprovação humana.
- Nenhuma entrega é certificada apenas porque um modelo devolveu texto.
