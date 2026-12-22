# Pechoty — Padrão próprio de entrega de produto e engenharia

**Estado:** norma operacional do repositório.  
**Âmbito:** todas as fases, módulos, agentes, integrações, interfaces e alterações de infraestrutura.  
**Fonte:** arquitectura e regras existentes da Pechoty, verificadas no repositório. Este documento não copia o pacote TERMINAR; transforma os seus princípios num contrato próprio da Pechoty.

## 1. Contexto e identidade do produto

A Pechoty Entertainment é um escritório digital liderado pelo Fundador, com uma IA Mãe que coordena os 12 agentes existentes. O sistema serve a operação interna da empresa e a preparação/entrega de serviços digitais a empresas, profissionais e marcas.

A plataforma não é uma demonstração de dashboards. Cada módulo deve apoiar um processo de trabalho real, com dados persistidos, permissões de servidor, estados explícitos, evidência e recuperação.

### Utilizadores e autoridade
- **Fundador:** autoridade máxima; aprova decisões sensíveis, alterações de produção e compromissos externos.
- **Operador:** executa apenas as acções atribuídas pelas permissões efectivas da D1.
- **Auditor:** consulta apenas os recursos concedidos.
- **Agentes:** identidades operacionais internas; não são utilizadores humanos e não recebem autoridade por aparecerem no painel.
- **Clientes:** só acedem a superfícies próprias quando autenticação, isolamento por cliente e consentimentos estiverem implementados e testados.

O roster do sistema permanece exactamente em **12 agentes**. Perfis de ferramentas externas não contam como novos agentes da Pechoty.

### Objectivo de negócio
Transformar pedidos em entregáveis digitais verificáveis, com processos de pesquisa, marketing, criação, produção, vendas, atendimento, operações e controlo de qualidade. A IA Mãe coordena; os agentes executam tarefas dentro dos seus limites; o Fundador conserva a decisão final sobre risco, dinheiro, reputação e compromissos.

### Restrições inegociáveis
- Orçamento autorizado: **0 USD**. Não activar planos pagos, overage, auto-upgrade, trials convertíveis, compras, publicidade ou serviços com custos ocultos.
- A existência de uma chave não prova que um fornecedor é gratuito, elegível ou funcional.
- Não usar dados fictícios como se fossem actividade real.
- Não declarar uma tarefa concluída sem resultado persistido e evidência técnica.
- Não alterar D1 de produção, Worker/Pages de produção, segredos, domínios, permissões ou recursos Cloudflare sem backup/verificação e autorização específica.
- Não executar publicações, mensagens externas, campanhas, pagamentos, contratos, marcações confirmadas ou compromissos com clientes sem aprovação humana específica.
- Preservar o projecto e o histórico existentes; não criar segunda fonte de verdade nem duplicar agentes, filas, CRM ou bases de dados.

## 2. Produto: fluxo principal e critérios de conclusão

O fluxo de trabalho da Pechoty é:
1. **Pedido/briefing:** objectivo, utilizador, contexto, restrições e resultado pretendido.
2. **Planeamento:** decomposição em tarefas, responsáveis, dependências, riscos e critérios de aceitação.
3. **Execução:** agente e ferramenta autorizados produzem um resultado persistente.
4. **Verificação:** validação independente, automática ou humana conforme o risco.
5. **Aprovação:** o Fundador decide quando existe risco, compromisso externo ou publicação.
6. **Entrega:** artefactos, versões, evidências, limitações e estado final ficam registados.
7. **Aprendizagem:** falhas, feedback e decisões são incorporados na base de conhecimento sob governação.

Uma tarefa não passa de planeada para concluída apenas porque foi criada, porque um modelo respondeu, porque o código foi escrito ou porque o CI passou.

### Definição dos estados
| Estado | Significado verificável |
|---|---|
| Não iniciado | Ainda não existe execução. |
| Em implementação | Código/documentação está a ser alterado. |
| Em revisão | Implementação existe; aguarda validação. |
| Bloqueado | Depende de credencial, quota, aprovação, recurso ou evidência ausente. |
| Integrado | Código entrou na branch principal e os checks obrigatórios passaram. |
| Preview validado | Build isolado/preview passou; não prova produção. |
| Produção validada | Deploy activo confirmado e testes autenticados do fluxo real concluídos. |
| Concluído | Todos os critérios de aceitação aplicáveis foram demonstrados, sem pendências escondidas. |

Nunca converter automaticamente integrado, preview validado ou configurado em produção validada.

## 3. Contrato obrigatório para cada alteração

Antes de editar, registar no PR ou plano:
- Problema concreto e utilizador afectado.
- Resultado observável pretendido.
- Superfícies afectadas: frontend, Worker, D1, R2, fornecedores, CI ou produção.
- Ficheiros, rotas, tabelas, permissões e agentes envolvidos.
- Dependências e pré-condições.
- Dados que serão lidos, criados, actualizados ou eliminados.
- Efeitos externos e custo potencial.
- Testes de sucesso, falha, autorização, concorrência e recuperação.
- Critério de rollback ou compensação.
- O que fica explicitamente fora do âmbito e porquê.

Se um requisito essencial estiver ambíguo, não inventar uma regra de negócio. Implementar apenas a parte segura e marcar a dependência concreta como bloqueio.

### Contrato de entrada
Cada rota, ferramenta ou etapa deve definir identidade do actor e papel/permissão; identificador de correlação e idempotência quando altera estado; esquema, tipos, obrigatoriedade e limites; validação no servidor; origem e classificação dos dados; consentimento ou aprovação necessária; comportamento perante entrada inválida, repetida ou incompleta.

### Contrato de saída
Cada operação deve devolver estado inequívoco; identificador do recurso/execução criado ou reutilizado; resultado persistido ou referência ao artefacto; evidência verificável; erro normalizado e mensagem segura; indicação explícita de aprovação pendente, integração ausente ou execução bloqueada.

Não devolver sucesso antes da persistência e da auditoria exigida. Não devolver dados internos, tokens, segredos, stack traces ou conteúdo de outros proprietários.

## 4. Regras de implementação e agentes

Estas regras aplicam-se ao código humano e a todos os agentes:
1. Inspeccionar código, esquema real, padrões e testes existentes antes de criar uma estrutura.
2. Reutilizar entidades e serviços existentes quando representam a mesma responsabilidade.
3. Não criar placeholders, botões decorativos, endpoints sem handler, ferramentas sem adaptador ou estados que insinuem execução inexistente.
4. Implementar o caminho completo: interface, contrato, autenticação, autorização, validação, persistência, auditoria, erro, recuperação e testes.
5. Não deixar configuração obrigatória para uma fase futura sem declarar o módulo como bloqueado e impedir a acção no produto.
6. Não criar dependências novas sem necessidade demonstrada e verificação de custo/licença.
7. Manter compatibilidade com dados e histórico existentes.
8. Separar factos verificados, inferências, estimativas e recomendações.
9. Não usar o mesmo agente como único produtor e verificador de trabalho de risco elevado.
10. Nunca simular chamada externa, publicação, venda, pagamento ou teste de integração.



### Separação de dados do FOUNDER_ADVISOR

- O FOUNDER_ADVISOR é pessoal, não é um 13.º agente empresarial nem uma extensão do orçamento ou CRM da Pechoty.
- O seu contexto aprovado limita-se a knowledge_items e operational_memory com access_level=restricted e department=Fundador. Não recebe automaticamente registos company ou department.
- A criação de tarefas para FOUNDER_ADVISOR é exclusiva do Fundador.
- A orquestração empresarial padrão da IA Mãe exclui FOUNDER_ADVISOR. O Fundador pode criar uma tarefa pessoal directa; qualquer oportunidade empresarial deve ser convertida em pedido de delegação à IA Mãe.
- O contexto pessoal não é copiado para os agentes empresariais. A partilha exige decisão explícita e um novo registo com âmbito adequado.

### Perfis e ferramentas
- A IA Mãe planeia, delega, acompanha e escala; não pode conceder a si própria permissões.
- Cada ferramenta exige esquema, adaptador real, permissão por agente, classificação de risco, timeout, limites, idempotência, auditoria e teste.
- Ferramentas não implementadas ficam indisponíveis no runtime e no painel.
- Uma resposta de texto não é um artefacto de produção; um prompt não é uma imagem; um roteiro não é um vídeo; um handoff manual não é uma publicação.
- Os agentes continuam limitados aos 12 registos oficiais.

## 5. Segurança, dados e recuperação

### Identidade e acesso
- Todas as rotas administrativas exigem sessão válida e autorização server-side.
- Permissões são deny-by-default; ocultar um botão não é controlo de segurança.
- Isolamento por proprietário/cliente aplica-se na consulta e na mutação.
- Não aceitar identidade de proprietário enviada pelo browser como fonte de autoridade.
- Segredos só em Cloudflare Worker Secrets; nunca em frontend, Git, D1, logs ou artefactos.
- Operações de risco registam actor, papel, recurso, decisão, request/correlation ID e resultado.

### Entrada, ficheiros e conteúdo
- Validar tipo, assinatura, tamanho e estrutura no servidor.
- Ler streams com limite; não confiar apenas em Content-Length ou MIME do browser.
- Guardar ficheiros privados por defeito; sem URL pública ou partilha implícita.
- Verificar propriedade antes de listar, visualizar, descarregar, alterar ou apagar.
- Usar idempotência estável em retries de operações que criam dados.
- Tratar falhas parciais entre R2 e D1 com compensação, quarentena ou reconciliação auditável.
- Não apresentar um ficheiro como guardado se metadados, objecto e auditoria não estiverem coerentes.

### Banco e migrações
Antes de cada migração de produção:
1. Consultar o ledger e o esquema reais da D1.
2. Identificar migrations já aplicadas, incluindo colisões históricas de nomes.
3. Criar export/backup e confirmar que pode ser localizado e restaurado.
4. Ensaiar em base isolada compatível.
5. Validar contagens, constraints, índices, permissões e compatibilidade do Worker.
6. Preparar plano de rollback ou compensação.
7. Obter autorização específica antes de aplicar.
8. Verificar o estado final directamente na D1 e guardar evidência.

Nunca reaplicar migrações antigas nem inferir estado apenas pelo nome do ficheiro.

### Falhas e recuperação
- Distinguir falha transitória, permanente, de configuração, de quota, de autorização e de validação.
- Repetir apenas operações seguras e idempotentes.
- Preservar histórico de tentativas e resultados.
- Não limpar erros permanentes sem motivo e registo.
- Se uma operação parcial deixar objecto ou registo órfão, abrir reconciliação explícita; não declarar limpeza concluída sem confirmação.
- Mensagens ao utilizador explicam o que aconteceu e a acção segura seguinte sem expor detalhes internos.

## 6. Interface e experiência de utilização

Cada ecrã funcional tem de possuir estado inicial/carregamento; estado vazio; sucesso confirmado; erro compreensível; estado bloqueado por configuração/permissão; estado de processamento sem submissões duplicadas; acessibilidade por teclado, rótulos, foco e mensagens de estado; layout utilizável em telemóvel e desktop.

- Botões executam a acção anunciada; não usar acções sem handler.
- Não mostrar estado verde quando só existe configuração ou build.
- Não apresentar dados de exemplo como dados reais.
- Acções destrutivas exigem confirmação contextual e verificação server-side.
- Pré-visualizações e downloads privados usam a sessão e verificam propriedade.
- A interface não promete uma função cujo adaptador ou recurso de backend esteja desactivado.

## 7. Testes e evidência mínima

A validação é cumulativa. Cada alteração corre os testes afectados e a suite global disponível.

| Camada | Evidência exigida |
|---|---|
| Código | Parse/lint/build aplicável sem erros. |
| Unidade | Regras, limites, formatos e estados de erro. |
| Runtime | Handler real com bindings simulados, incluindo persistência e falhas. |
| Segurança | Sem sessão, papel errado, proprietário errado, permissão revogada, entrada maliciosa. |
| Idempotência | Repetição igual reutiliza; repetição conflitante é recusada; concorrência não duplica. |
| Integração | Binding/fornecedor real só com quota gratuita confirmada e autorização. |
| UI | Fluxo completo, vazio, erro, loading, teclado e mobile. |
| Preview | Build isolado concluído e URL/commit associados. |
| Produção | Deploy activo confirmado, migração verificada, smoke test autenticado e evidência persistida. |

Um teste mock não prova integração real. CI verde não prova deploy. Preview verde não prova produção.

## 8. Publicação e operação

Antes de publicar: domínio e HTTPS confirmados; branch e commit exactos identificados; build Pages e Worker aprovados; variáveis e bindings revistos sem expor segredos; migrations/backup/restore verificados quando aplicável; permissões e isolamento testados; fluxo principal validado em sessão real; logs, health e rollback disponíveis; custos/quotas e overage confirmados como gratuitos ou bloqueados; aprovações humanas registadas para efeitos externos.

Depois de publicar: confirmar versão activa e tráfego; testar autenticação e fluxo representativo; verificar erros e auditoria; comparar estado da D1 com o esperado; documentar resultado e janela de observação; reverter ou suspender se houver regressão.

O deploy não é autorizado por um simples merge. Deve haver autorização específica quando altera produção ou recursos com efeitos externos.

## 9. Validação com utilizadores reais

Antes de declarar um módulo pronto para clientes:
- Testar com utilizadores representativos, sem instruções sobre onde clicar.
- Observar se concluem o objectivo principal.
- Registar pontos de bloqueio, erros, expectativas e tempo.
- Não inventar entrevistas ou resultados.
- Corrigir problemas repetidos antes de alargar a disponibilização.
- Guardar data, versão testada, perfil do utilizador e evidência não sensível.

Se ainda não houve teste com utilizadores, declarar **VALIDAÇÃO COM UTILIZADORES PENDENTE**, mesmo que os testes técnicos passem.

## 10. Definition of Done — bloqueio de fecho

Uma tarefa só pode ser marcada CONCLUÍDA quando todos os pontos aplicáveis estiverem demonstrados:
- [ ] Problema e resultado esperado descritos.
- [ ] Fluxo principal implementado de ponta a ponta.
- [ ] Controlos de acesso aplicados no servidor.
- [ ] Dados validados, persistidos e isolados correctamente.
- [ ] Idempotência e concorrência cobertas quando aplicável.
- [ ] Auditoria e recuperação implementadas para mutações.
- [ ] Estados de carregamento, vazio, sucesso, erro e bloqueio existem na UI.
- [ ] Não existem botões, rotas, ferramentas ou métricas fictícias.
- [ ] Testes de sucesso, falha e segurança passam.
- [ ] CI e builds aplicáveis passam no commit exacto.
- [ ] Preview e produção identificados separadamente.
- [ ] Migrações, bindings, quotas e custos têm estado verificado.
- [ ] Documentação, contratos e instruções actualizados.
- [ ] Pendências ligadas a dependência concreta e não escondidas.
- [ ] Entrega tem evidência verificável e responsável.

Se qualquer ponto obrigatório falhar, o estado é EM REVISÃO ou BLOQUEADO, nunca CONCLUÍDO.

## 11. Estado real conhecido da biblioteca multimédia

- PRs #54 e #55 implementam endpoints autenticados de upload, listagem, detalhe e leitura privada com controlo de proprietário e auditoria.
- PR #56 adicionou a página Biblioteca multimédia ao painel. PR #57 fechou identidade explícita do proprietário, idempotência estável em retries, reprodução de áudio e contrato de conclusão. CI e Worker preview passaram.
- PR #58 em validação acrescenta remoção auditada e recuperável, com estados stored/quarantined/deleted, confirmação na UI e contrato HTTP detalhado.
- Cloudflare Pages publicou o commit `d0e6c460fcb238f14c210075e65ebf8e9c84a12f` em produção. O Worker também foi automaticamente publicado a partir do mesmo commit: versão 162, deployment `2b30558f-3576-4bb2-a0fe-d141ee256819`, concluído em 2026-12-15 21:16:44 UTC. A publicação não activou a biblioteca porque a migration 0025 e o binding R2 continuam ausentes.
- Consulta read-only à D1 de produção confirmou que a tabela `media_assets` não existe e que a migration 0025 não está registada.
- A API Cloudflare devolveu 403 ao listar buckets R2, com a indicação de que R2 precisa de ser activado no Dashboard. Não existe bucket nem binding MEDIA_BUCKET verificado.
- Não existe evidência de upload real em produção.
- Geração de imagem e transcrição de áudio continuam desactivadas; armazenamento de ficheiros não equivale a geração/transcrição.
- Até a migration e o bucket estarem configurados e testados, a biblioteca deve mostrar o estado bloqueado e não simular sucesso. R2 tem uma franquia gratuita mensal, mas o consumo acima da franquia é cobrado; as spending limits documentadas pela Cloudflare cobrem Workers e Durable Objects, não R2. A política de orçamento 0 USD impede activar R2 sem uma salvaguarda de custo compatível e aprovada.

## 12. Registo de decisão

Qualquer excepção a este padrão precisa de requisito e motivo; risco aceite; âmbito e duração; aprovador; compensações e teste; data de revisão.

Sem esse registo, prevalece este padrão.

## Salvaguarda de armazenamento Backblaze B2

A contagem D1 de activos da aplicação não representa necessariamente o consumo total do bucket: podem existir objectos fora do registo e versões anteriores retidas. Os buckets B2 são versionados; um DELETE pelo nome não remove as versões anteriores. Por isso, antes de cada escrita, o Worker percorre todas as páginas de `ListObjectVersions`, soma o tamanho de todas as versões, reconcilia os activos persistidos e reserva uploads multipart pendentes. Esta operação é uma leitura de inventário (Class C); não cria nem elimina objectos. A escrita permanece bloqueada até `B2_STORAGE_USAGE_VERIFIED=true`, definido pelo Fundador apenas depois de auditar o uso total da conta. O valor `B2_OTHER_BUCKETS_BYTES` representa os bytes usados pelos restantes buckets e é somado ao inventário do bucket Pechoty e às reservas pendentes. Produção e preview mantêm `B2_STORAGE_USAGE_VERIFIED=false` por defeito e `B2_OTHER_BUCKETS_BYTES=0` até essa auditoria; o valor deve ser revisto sempre que outros buckets mudem. O teste de integração B2 é estritamente read-only: inventaria versões e testa HeadObject/leitura parcial; não cria, elimina nem altera objectos. A quota interna de 8 GiB é uma margem adicional, não uma garantia de billing nem um limite imposto pelo fornecedor.



## 13. Fase 45 — salvaguarda de escrita Backblaze B2

- A leitura do inventário usa ListObjectVersions com paginação e contabiliza versões retidas e marcadores de eliminação.
- O uso dos restantes buckets da conta é uma atestação separada do Fundador; o valor desconhecido nunca é tratado como zero.
- A escrita exige B2_STORAGE_USAGE_VERIFIED=true, valor numérico auditado em B2_OTHER_BUCKETS_BYTES e a tabela b2_storage_write_locks.
- Um lease global, exclusivo e expirável serializa a leitura de capacidade e a reserva inicial de novas escritas. Se a D1, a tabela, o lease ou o inventário não estiverem disponíveis, a operação falha fechada.
- A reserva pending_upload é persistida antes de libertar o lease; uploads multipart em curso continuam contabilizados enquanto a transferência ocorre.
- O diagnóstico de integração é somente de leitura: inventário de versões, HeadObject e leitura parcial de um activo existente. Não cria, elimina ou altera objectos.
- Um evento de auditoria read-only tem estado read_only, nunca success de escrita. A UI não o apresenta como teste de escrita/remoção.
- A migration 0045_b2_storage_write_lock.sql é aditiva e não foi aplicada em produção nesta execução.


## 14. Fase 46 — FOUNDER_ADVISOR manual-only

- O briefing pessoal diário é iniciado pelo Fundador através do endpoint protegido company-opening; o scheduler geral não o executa.
- A tarefa pessoal do FOUNDER_ADVISOR e a tarefa empresarial do CREATOR são independentes. Não existe dependência automática nem transmissão do resultado pessoal para o pipeline empresarial.
- Planos empresariais aprovados pela IA Mãe não podem atribuir tarefas a FOUNDER_ADVISOR. O Fundador cria tarefas pessoais directamente.
- A migration 0046_founder_advisor_manual_only.sql desactiva a linha de schedule legada sem apagar histórico.
- A health/readiness e o Command Center exigem o registo 0046; a migration ainda não foi aplicada em produção.


## 15. Fase 47 — leitura de conteúdo Notion em modo read-only

- O adaptador pesquisa páginas e lê a página e os seus blocos/filhos por GET, com paginação limitada.
- Limites máximos por leitura: 200 blocos, profundidade 2, 12 pedidos HTTP e 100.000 caracteres; o resultado declara quando foi truncado.
- A interface apresenta uma pré-visualização escapada e mantém o link para abrir a página no Notion.
- Não existem operações de escrita Notion. Pesquisa, teste de credencial e leitura são Founder-only. O estado só pode ser marcado como testado após Secret e acesso reais, não por testes simulados.
