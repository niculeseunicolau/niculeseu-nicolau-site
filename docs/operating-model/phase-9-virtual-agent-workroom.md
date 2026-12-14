# Fase 9 — Sala de trabalho virtual dos agentes

**Estado:** em implementação. Esta fase altera apenas a experiência privada do AI Office; não altera a execução de tarefas, permissões, dados de produção ou integrações externas.

## Objectivo

Transformar a página existente **Salas virtuais** numa sala de trabalho operacional que represente exclusivamente actividade real já registada pelo backend.

## Âmbito

1. **Equipas e agentes:** apresentar agentes e departamentos a partir da API existente, sem listas de agentes fictícias ou estados inferidos.
2. **Actividade em tempo real:** consolidar eventos operacionais, mensagens internas e alterações observáveis; indicar sempre a hora da última actualização e distinguir ausência de dados de falha de ligação.
3. **Delegação e tarefas:** apresentar tarefas, responsável, prioridade, estado, dependências e evidência disponível através dos endpoints existentes. Não criar tarefas automaticamente nesta página.
4. **Conversas e decisões:** mostrar mensagens departamentais e decisões registadas, preservando autor e timestamp.
5. **Aprovações do Fundador:** mostrar pedidos pendentes e o seu estado. Qualquer decisão continua sujeita às permissões e aos endpoints já existentes.
6. **Erros e recuperação:** evidenciar tarefas falhadas, tentativas e bloqueios apenas quando esses dados forem devolvidos pela API; não simular recuperação.
7. **Produtividade:** usar contagens derivadas de tarefas/eventos reais, com período e fórmula visíveis. Não atribuir pontuações arbitrárias nem classificar agentes sem base de dados suficiente.

## Restrições obrigatórias

- Preservar identidade visual, autenticação, navegação e compatibilidade móvel existentes.
- Reutilizar APIs e permissões actuais; não duplicar lógica de negócio no frontend.
- Não introduzir migrações D1 nesta fase sem necessidade demonstrada.
- Não criar dados de demonstração, agentes, mensagens, tarefas ou métricas sintéticas.
- Não activar fornecedores, chamadas de IA, integrações pagas ou acções externas.
- Publicação, mensagens externas, pagamentos e contratos continuam sob aprovação humana.
- Não alterar segredos, bindings, Worker de produção ou dados D1 de produção durante o desenvolvimento.

## Critérios de aceitação

- A sala apresenta agentes, tarefas, eventos, mensagens e aprovações provenientes das APIs existentes.
- Estados vazios, erros de API e dados indisponíveis são apresentados de forma distinta.
- Actualização manual e actualização periódica não duplicam registos nem criam actividade.
- Cada item conserva origem, estado e timestamp quando fornecidos pela API.
- A interface funciona em desktop e mobile e mantém o acesso autenticado.
- Nenhuma acção sensível pode ser executada sem os controlos de autorização já existentes.
- Testes automatizados e revisão do diff passam antes de integração na `main`.
- A fase só pode ser declarada concluída após validação da interface com dados reais em ambiente controlado; não basta uma captura estática.

## Fora do âmbito

Integrações empresariais adicionais (Fase 10) e CRM/receitas avançados (Fase 11).
