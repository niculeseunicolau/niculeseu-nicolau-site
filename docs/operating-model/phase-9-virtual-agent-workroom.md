# Fase 9 — Sala de trabalho virtual dos agentes

**Estado:** interface implementada na `main`; validação operacional final pendente. Esta fase altera apenas a experiência privada do AI Office; não altera a execução de tarefas, permissões, dados de produção ou integrações externas.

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


## Extensão aprovada — Centro de Quotas e Consumo

O Centro de Quotas integra a sala operacional da Fase 9 para permitir ao Fundador acompanhar a disponibilidade e o consumo dos serviços utilizados pelos agentes, sem activar consumo adicional nem contratar serviços.

### Serviços abrangidos

- Google Gemini
- Groq
- Cloudflare Workers AI
- Tavily
- Outros fornecedores apenas quando forem efectivamente integrados.

### Informação apresentada

- Limite e saldo restante, quando o fornecedor disponibilizar esses dados oficialmente.
- Consumo diário e mensal.
- Ciclo e data de renovação, apenas quando confirmados.
- Alertas de aproximação ao limite e de quota esgotada.
- Estado: activo, limitado, esgotado, expirado ou indisponível.
- Histórico de consumo e de alterações de configuração.

### Origem e confiança dos dados

Cada valor deve ser identificado explicitamente como:

1. **Automático/oficial:** obtido directamente de API ou painel oficial do fornecedor.
2. **Estimado/local:** calculado a partir dos pedidos que o próprio sistema regista; nunca apresentado como saldo oficial do fornecedor.
3. **Manual:** limite, ciclo ou data introduzidos pelo Fundador; mostrar quem actualizou e quando.

Se um fornecedor não expuser quota por API, apresentar **INDISPONÍVEL — consulta manual necessária**. Não inventar saldos, limites, datas de renovação ou preços.

### Renovação e controlo de custos

- Mostrar a data/ciclo de renovação quando houver confirmação documental ou configuração manual validada.
- Reiniciar contadores locais apenas segundo o ciclo configurado e identificado; preservar histórico.
- Alertas não podem disparar compras, upgrades, subscrições ou pagamentos.
- Nenhuma renovação paga, compra de créditos ou alteração de plano é automática.
- Respeitar orçamento operacional de 0 USD: não efectuar chamadas de teste nem consumir créditos para recolher métricas sem autorização expressa e confirmação de quota gratuita disponível.
- Não guardar nem apresentar chaves API ou outros segredos na interface.

### Critérios de aceitação adicionais

- Cada fornecedor mostra a origem do dado, última sincronização e nível de confiança.
- Dados oficiais, estimativas locais e valores manuais são visualmente distintos.
- Indisponibilidade de API não é confundida com quota zero ou quota esgotada.
- Alertas são informativos e não executam acções externas.
- Histórico não é apagado quando começa um novo ciclo.
- Não são necessárias novas migrações D1 se as tabelas existentes suportarem o registo; qualquer alteração de esquema exige justificação, backup verificado e autorização separada.

## Critérios de aceitação

- A sala apresenta agentes, tarefas, eventos, mensagens e aprovações provenientes das APIs existentes.
- Estados vazios, erros de API e dados indisponíveis são apresentados de forma distinta.
- Actualização manual e actualização periódica não duplicam registos nem criam actividade.
- Cada item conserva origem, estado e timestamp quando fornecidos pela API.
- A interface funciona em desktop e mobile e mantém o acesso autenticado.
- Nenhuma acção sensível pode ser executada sem os controlos de autorização já existentes.
- Testes automatizados e revisão do diff passam antes de integração na `main`.
- A fase só pode ser declarada concluída após validação da interface com dados reais em ambiente controlado; não basta uma captura estática.

## Verificação técnica e pendências conhecidas

- A Sala Virtual consome os endpoints existentes de agentes, tarefas, eventos, aprovações, integrações e mensagens departamentais.
- A métrica de produtividade usa apenas o máximo de 200 tarefas devolvidas pelo endpoint, ordenadas por prioridade e data; não constitui uma série temporal nem histórico integral.
- O backend não fornece telemetria de tokens/custos, saldos oficiais, ciclos de renovação, configuração manual persistente ou histórico de quotas. O Centro de Quotas assinala esses campos como indisponíveis e apenas indica a presença das configurações de integração.
- A validação estática de sintaxe JavaScript e IDs HTML duplicados passou; continua pendente o teste autenticado de ponta a ponta com dados reais e confirmação do deploy/ambiente de produção.
- Por estas razões, a fase não deve ser marcada como concluída até resolver os critérios de quota e executar a validação controlada descrita acima.

## Fora do âmbito

Integrações empresariais adicionais (Fase 10) e CRM/receitas avançados (Fase 11).
