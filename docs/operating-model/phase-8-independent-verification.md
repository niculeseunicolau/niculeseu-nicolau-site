# Fase 8 — Verificação independente, observabilidade e qualidade operacional

**Estado:** especificação de implementação aprovada; não confundir especificação com código já publicado.

## Objectivo

Impedir que uma tarefa seja marcada como concluída apenas porque o modelo devolveu texto. Cada entrega deve passar por verificações proporcionais ao tipo de tarefa, com evidência auditável, antes de desbloquear tarefas dependentes.

## Princípios

1. Separar execução e verificação: o agente executor não pode aprovar a própria entrega.
2. Verificação determinística primeiro; segundo agente/modelo apenas quando a natureza do resultado exigir avaliação semântica.
3. Uma falha de verificação não pode libertar tarefas dependentes.
4. Repetições devem ser idempotentes; nunca duplicar acções externas.
5. O sistema deve explicar o motivo exacto de aprovação, rejeição ou revisão humana.
6. Nenhum dado, fonte, cliente, receita ou resultado pode ser inventado.
7. Custos externos devem estar desligados por defeito e sujeitos a limites explícitos.

## Escopo técnico

### 8.1 Contrato de entrega e verificação
- Formalizar schemas de entregáveis por tipo: pesquisa, análise, conteúdo, CRM, operação e código.
- Interpretar `acceptance_criteria_json` como critérios executáveis e versionados.
- Verificações determinísticas: campos obrigatórios, JSON/schema, referências e URLs, evidências citadas, datas, duplicados, limites de tamanho e consistência entre entrada e saída.
- Estado de verificação separado do estado de execução: `pending`, `passed`, `failed`, `needs_human_review`.
- Persistir verificador, versão da regra, resultado, evidências e timestamp.

### 8.2 Separação de papéis
- Agente executor produz o entregável.
- Agente revisor independente verifica sem reescrever silenciosamente a entrega.
- ORION coordena a resolução de falhas e cria tarefas de correcção com referência à execução original.
- GUARDIÃO continua a controlar publicação externa e operações sensíveis.

### 8.3 Observabilidade e rastreabilidade
- Correlation ID único de ponta a ponta.
- Eventos estruturados para criação, atribuição, claim, handoff, execução de ferramenta, verificação, retry, bloqueio e aprovação humana.
- Registo de provider/model, latência, tokens/custo quando disponíveis, fallback e erro.
- Painel com fila, tarefas bloqueadas, idade da fila, taxa de sucesso, retries, falhas por agente e ferramentas utilizadas.
- Alertas para falhas consecutivas, fila parada, lease expirada e credenciais em falta; nunca registar segredos.

### 8.4 Governança
- Permissões deny-by-default por agente e ferramenta.
- Limites de tentativas, tempo, tamanho de contexto e custo.
- Escritas externas, pagamentos, contratos, publicação, mensagens e reservas sempre exigem aprovação humana explícita.
- Auditoria imutável de decisões e alterações de permissões.
- Política de retenção e minimização de dados pessoais.

## Critérios de aceitação da Fase 8

- [ ] Migração aditiva validada em D1 de preview e backup/export da produção antes de aplicar.
- [ ] Testes unitários e de integração para todos os estados de verificação.
- [ ] Entrega inválida fica bloqueada e não desbloqueia dependentes.
- [ ] Entrega válida é aprovada com evidência e desbloqueia dependentes.
- [ ] Revisor é distinto do executor.
- [ ] Retry e reexecução não duplicam tool calls.
- [ ] Eventos permitem reconstruir a cadeia completa por correlation ID.
- [ ] Painel mostra estados reais, sem métricas fictícias.
- [ ] Testes de permissões confirmam que nenhuma acção sensível contorna aprovação.
- [ ] CI verde, Worker publicado, health verificado e smoke test de ponta a ponta.

## Ordem de implementação

1. Inspeccionar os schemas actuais e as rotas de tarefas; não duplicar tabelas ou mecanismos existentes.
2. Desenhar migração mínima para estado e evidência de verificação.
3. Implementar verificador determinístico e testes antes de integrar revisão por modelo.
4. Integrar revisor independente com orçamento/limites e fallback seguro.
5. Tornar o dispatcher dependente de verificação aprovada, não apenas de `tasks.status='completed'`.
6. Instrumentar eventos e métricas operacionais.
7. Actualizar o painel admin para expor estados e motivos.
8. Executar testes de regressão, preview, backup, migração de produção, deploy e smoke tests.
9. Só então certificar a Fase 8.

## Dependências e limites actuais

- A Fase 7A/7B continua pendente de confirmação operacional da primeira execução real agendada do SCOUT com Tavily e dos registos de tool execution.
- A Fase 8 pode ser construída em paralelo sem alterar nem apagar tarefas existentes.
- O perfil Pechoty em D1 está em `draft`; aprovação de conhecimento continua a ser uma decisão do fundador.
- Não assumir que plugins externos, Proofable, Teamily AI ou serviços pagos estão ligados ao Worker Pechoty. Qualquer integração precisa de contrato, credenciais próprias, permissões e teste explícito.
