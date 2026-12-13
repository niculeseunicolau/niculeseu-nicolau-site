# Fase 7B — Consolidação da fundação operacional

**Estado:** implementação inicial preparada numa branch isolada; não publicada nem aplicada à D1 de produção.

## Objectivo

Consolidar o conhecimento empresarial e preparar a evolução do executor existente para uma operação multiagente durável, verificável e governada. Esta fase não cria um segundo backend, CRM, registo de agentes ou base de conhecimento.

## Evidência de partida

- A D1 de produção já contém knowledge_items, knowledge_item_versions, operational_memory, tasks, task_runs, task_tool_executions, department_messages e agent_tool_permissions.
- A migração 0012_agent_execution_tools está registada na D1 de produção.
- O catálogo tem ferramentas internas autorizadas e Tavily configurada como segredo do Worker; a execução real de Tavily ainda precisa de prova.
- Na última consulta de produção, não havia registos em task_tool_executions nem conhecimento aprovado.
- POST /api/admin/orchestrate cria tarefas pendentes. Não as executa nem acompanha automaticamente.
- A execução de tarefas é iniciada por pedido explícito a POST /api/admin/tasks/:id/run.
- Não foi identificado consumidor de fila ou handler scheduled no Worker actual.
- O painel e o Worker usam a D1 existente; a evolução deve preservar essa topologia.

## Entrega inicial desta branch

A migração 0013_founder_reviewable_company_knowledge.sql introduz um único perfil empresarial inicial, derivado apenas do README do repositório. O registo:
- é criado como draft, nunca como aprovado;
- inclui hash de integridade e snapshot de versão;
- identifica a fonte documental;
- declara explicitamente os dados que ainda não estão confirmados;
- não cria clientes, preços, serviços comerciais novos nem promessas;
- é idempotente e não altera registos existentes.

O Fundador deve rever e aprovar o registo pela interface autenticada antes de ser injectado no contexto dos agentes.

## Contratos obrigatórios para a evolução do executor

1. Identidade e autorização: cada agente é identificado por ID estável; ferramenta e escopo são verificados no servidor em cada execução.
2. Plano persistido: cada objectivo tem plano, tarefas, dependências, critérios de aceitação, prioridade, prazo e estado observável.
3. Delegação explícita: o agente coordenador atribui tarefas apenas a agentes activos e capazes; cada handoff transporta referências e contexto mínimo necessário.
4. Execução concorrente segura: claim atómico, lease, idempotência por operação, limite de concorrência e prevenção de ciclos/dependências impossíveis.
5. Retentativas controladas: separar falha transitória de falha permanente; aplicar limite de tentativas, backoff, timeout e estado terminal.
6. Verificação independente: um agente executor não pode certificar sozinho a qualidade do próprio entregável quando a tarefa exige validação.
7. Entregáveis: guardar resultado estruturado, referências, hashes e artefactos; não confundir texto gerado com acção externa concluída.
8. Observabilidade: request/correlation ID, task ID, run ID, agent ID, tool execution ID, duração, provider/model, fallback e erro sanitizado.
9. Memória governada: apenas conhecimento aprovado, dentro da validade e do âmbito de acesso; decisões e lições novas começam em rascunho.
10. Segurança: pagamentos, contratos, publicação, mensagens externas e confirmações de reserva continuam bloqueados sem aprovação humana e executor específico.
11. Recuperação: execução interrompida não pode ficar presa em in_progress; leases expiradas devem ser reconciliadas sem duplicar efeitos.
12. Transparência: dashboards mostram estados reais; integração configurada não equivale a integração testada.

## Próximas entregas, pela ordem

- 7B.1: aprovar o perfil empresarial inicial e preencher serviços, preços, políticas e procedimentos a partir de informação confirmada pelo Fundador.
- 7B.2: adicionar dependências de tarefas, critérios de aceitação, tentativas, leases e correlação com migração aditiva.
- 7B.3: extrair a execução individual para um serviço reutilizável e criar dispatcher de tarefas com limites.
- 7B.4: activar processamento agendado apenas após testes isolados, configuração explícita e observabilidade.
- 7B.5: introduzir mensagens estruturadas e handoffs com destinatário, tipo, estado e referência de tarefa.
- 7B.6: testes ponta a ponta com SCOUT/RESEARCH, pesquisa Tavily, conhecimento aprovado, reexecução idempotente e recuperação.
- 7B.7: actualizar documentação e certificar apenas capacidades demonstradas.

## Critérios de aceitação

- Migração testada duas vezes sem duplicação.
- Perfil empresarial permanece draft até decisão explícita do Fundador.
- Nenhum agente recebe conteúdo não aprovado.
- Uma tarefa multiagente percorre planeamento, delegação, execução, handoff, verificação e entrega com IDs correlacionados.
- Falhas e timeouts são recuperáveis sem duplicar ferramentas ou efeitos.
- Testes confirmam isolamento de permissões, bloqueios sensíveis e ausência de dados fictícios.
- D1 de produção só é alterada após backup verificável, ensaio isolado, revisão do diff e aprovação operacional.