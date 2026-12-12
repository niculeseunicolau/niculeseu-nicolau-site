# Fase 4A — Baseline seguro e reconciliação dos agentes

**Estado:** preparado para revisão; ainda não aplicado à D1 de produção.  
**Base:** merge da Fase 3 no commit `1ee0d1182126b05d762d108bab75e4e4ac3be750`.  
**Objectivo:** estabelecer um ponto de partida verificável e mapear os 12 agentes existentes sem criar duplicados nem alterar o histórico.

## 1. Estado real confirmado

A leitura da D1 confirmou:

- As 12 tabelas operacionais esperadas estão presentes.
- A tabela `agents` tem 14 colunas, incluindo `model_provider`, `model_id`, `skills_json`, `instructions` e `updated_by`.
- Existem exactamente 12 agentes; os 12 estão activos.
- Não existe a tabela `d1_migrations`.
- Os dois ficheiros históricos `0003_admin_sessions.sql` e `0003_operational_intelligence.sql` continuam no repositório e não devem ser reaplicados.
- O esquema observado contém os efeitos relevantes de ambos os conjuntos de alterações. Não se infere a ordem histórica da sua aplicação.

## 2. Regra de migrações

1. Manter os dois ficheiros `0003` como histórico; não os renomear nem executar novamente.
2. Usar numeração única a partir de `0004`.
3. O ficheiro `0004_safe_baseline_agent_reconciliation.sql` cria a tabela `d1_migrations` com um marcador `baseline_verified_pre_0004` e regista o próprio `0004` apenas depois de os 12 mapeamentos existirem.
4. O marcador só é inserido se a D1 apresentar as 12 tabelas esperadas, as 14 colunas de `agents`, exactamente os 12 códigos conhecidos e os 12 registos activos.
5. O marcador `baseline_verified_pre_0004` significa apenas que o estado actual foi verificado como ponto de partida. Não cria registos fictícios para `0001`, `0002` ou qualquer dos ficheiros `0003`, nem afirma qual dos dois `0003` foi executado primeiro.
6. Antes de aplicar: exportar/backup D1, executar preflight read-only, rever o diff e garantir plano de recuperação.
7. Depois de aplicar: executar as consultas de pós-validação abaixo. Se o marcador de baseline ou o registo `0004` não forem criados, ou o mapa não contiver 12 registos, parar; não improvisar nem executar migrações antigas.

## 3. Reconciliação dos 12 agentes

A tabela nova `agent_role_mappings` liga cada agente existente ao perfil lógico da Fase 2, usando o ID e código existentes. Não cria agentes nem substitui a tabela `agents`.

| Código existente | Domínio lógico | Perfil lógico |
|---|---|---|
| MOTHER | Direcção e governação | IA Mãe / orquestração |
| SCOUT | Inteligência, mercado e estratégia | Pesquisa de mercado |
| RESEARCH | Inteligência, mercado e estratégia | Pesquisa e validação |
| CREATOR | Marketing e crescimento | Criação de conteúdo |
| MARKETING | Marketing e crescimento | Estratégia e distribuição |
| SALES | Vendas e desenvolvimento de negócio | Qualificação comercial |
| PRODUCER | Criação e produção | Produção audiovisual |
| SUPPORT | Serviço ao cliente | Atendimento |
| COMMUNITY | Serviço ao cliente | Relacionamento |
| OPERATIONS | Operações e administração | Coordenação operacional |
| ADMIN | Operações e administração | Administração |
| ANALYST | Dados, conhecimento e desempenho | Análise de dados |

**Importante:** o mapa é uma reconciliação de identidade e responsabilidade lógica, não uma certificação de competência, não activa capacidades e não concede permissões de ferramentas. Os perfis de Tecnologia/Produto e Risco/Qualidade/Conformidade permanecem lacunas de cobertura a avaliar; não serão preenchidos criando agentes por antecipação.

## 4. Garantias do SQL 0004

- Não executa `UPDATE` ou `DELETE` sobre `agents`.
- Não cria registos em `agents`.
- Não altera tarefas, execuções, aprovações, leads, mensagens ou conhecimento.
- Usa `INSERT OR IGNORE` e chaves únicas para tornar a criação do baseline e do mapa repetível; o ledger regista `0004` apenas depois dos 12 mapeamentos.
- Usa FK para impedir que o mapa aponte para um agente inexistente.
- Se o baseline não for validado, não insere os mapeamentos.

## 5. Preflight — apenas leitura

```sql
SELECT name FROM sqlite_master
WHERE type='table'
ORDER BY name;

SELECT COUNT(*) AS total_agents,
       SUM(CASE WHEN status='active' THEN 1 ELSE 0 END) AS active_agents
FROM agents;

SELECT id, code, name, department, status
FROM agents
ORDER BY code;

PRAGMA table_info(agents);

SELECT name
FROM sqlite_master
WHERE type='table' AND name='d1_migrations';
```

## 6. Pós-validação — apenas leitura

```sql
SELECT * FROM d1_migrations
WHERE migration_id IN ('baseline_verified_pre_0004','0004_safe_baseline_agent_reconciliation');

SELECT COUNT(*) AS mapped_agents
FROM agent_role_mappings;

SELECT a.id, a.code, a.status, m.domain_key, m.profile_key, m.mapping_status
FROM agents a
LEFT JOIN agent_role_mappings m ON m.agent_id=a.id
ORDER BY a.code;

SELECT a.code
FROM agents a
LEFT JOIN agent_role_mappings m ON m.agent_id=a.id
WHERE m.agent_id IS NULL;
```

Critério de saída: um baseline, 12 mapeamentos, zero agentes sem mapeamento e os 12 IDs originais preservados. Confirmar também que as contagens de tarefas, execuções, aprovações, leads e mensagens não mudaram.

## 7. Estado do Workers Builds

O preview da branch da Fase 3 falhou porque executou `npx wrangler preview` sem bloco `previews` nem bindings de preview. Não foi configurado um binding de preview para a D1 de produção. O build disparado pelo merge na `main`, com `npx wrangler deploy`, terminou com sucesso e publicou a versão do Worker.

Não alterar o deploy principal por causa da falha isolada do preview. A configuração de preview deve ser tratada separadamente, apenas quando existir um ambiente D1 de preview seguro.

## 8. Bloqueios antes de produção

Este PR prepara a migração e os controlos, mas não aplica SQL. A aplicação em produção exige confirmação do backup e validação do SQL em cópia isolada da D1. Nenhuma autonomia, agente novo, permissão, cron ou integração é activada nesta etapa.


O campo `checksum` do ledger fica `NULL` nesta primeira migração porque o SQL não calcula o hash do próprio ficheiro. O futuro executor de migrações deverá calcular o SHA-256 externamente e validar o checksum antes de aplicar cada nova migração. Os dois ficheiros `0003` não são inseridos no ledger como se a ordem histórica fosse conhecida.
