# Pechoty Entertainment — Arquitectura Organizacional e Operacional (Fase 1)

**Estado:** proposta-base da Fase 1  
**Âmbito:** modelo organizacional, processos, responsabilidades, fluxos de trabalho e regras de coordenação.  
**Fora do âmbito desta fase:** criação técnica de agentes, configuração de modelos, integrações, migrações de base de dados e activação de automações.

## 1. Princípio de desenho

A Pechoty Entertainment será organizada por **fluxos de valor e capacidades de trabalho**, não por um número fixo de agentes nem por uma correspondência artificial de um agente para cada departamento.

A unidade de desenho é o trabalho que precisa de ser concluído. Para cada processo identificamos:
1. Resultado de negócio esperado.
2. Etapas e decisões necessárias.
3. Competências especializadas.
4. Agentes responsáveis por cada etapa.
5. Entregáveis e critérios de aceitação.
6. Dependências e passagens de trabalho.
7. Limites de autoridade e aprovações humanas.
8. Indicadores que provam o resultado.

Só depois desta análise se decide quantos agentes são necessários. Uma função pode ser executada por um agente, dividida por vários agentes ou temporariamente partilhada, desde que a responsabilidade final seja inequívoca.

## 2. Modelo organizacional

### 2.1 Direcção e coordenação central

**IA Mãe / Direcção Operacional**
- Converte os objectivos do Fundador em prioridades, programas e tarefas.
- Mantém a visão global das operações e resolve conflitos de prioridade.
- Selecciona equipas e agentes adequados, atribui responsáveis e define prazos.
- Acompanha dependências, bloqueios, capacidade e resultados.
- Solicita revisão independente quando o risco ou a importância o justifica.
- Escala decisões fora da sua autoridade para o Fundador.

A IA Mãe não deve executar pessoalmente todo o trabalho nem ser um ponto de bloqueio. Pode delegar a coordenação de um projecto ou fluxo a um responsável operacional, mantendo visibilidade e poder de intervenção.

**Fundador**
- Autoridade máxima sobre estratégia, orçamento, compromissos e reputação.
- Aprova contratos, despesas, pagamentos, compromissos externos, publicação pública e utilização de dados ou materiais sensíveis.
- Pode interromper, alterar ou cancelar qualquer iniciativa.
- Define limites de autonomia e prioridades empresariais.

### 2.2 Equipas funcionais

As equipas abaixo são domínios de trabalho. Não representam um quadro fechado de agentes. Cada domínio pode crescer, reduzir-se ou colaborar com outros conforme a carga de trabalho.

#### A. Inteligência, Mercado e Estratégia
**Missão:** reduzir incerteza e identificar oportunidades sustentadas por evidência.

Capacidades:
- Pesquisa de mercado e necessidades de clientes.
- Mapeamento de sectores, concorrentes e alternativas.
- Pesquisa regulatória e contextual de Angola e dos mercados-alvo.
- Benchmarking de ferramentas, custos e modelos de negócio.
- Análise de viabilidade e formulação de hipóteses.
- Recomendação de oportunidades com evidências, riscos e grau de confiança.

Entregáveis: dossier de mercado, mapa de concorrência, perfil de cliente, análise de oportunidade, registo de fontes e recomendação fundamentada.

#### B. Marketing e Crescimento
**Missão:** gerar atenção qualificada, procura e oportunidades mensuráveis.

Capacidades que devem permanecer distintas:
- **Inteligência de audiência:** segmentos, dores, comportamento, procura e canais.
- **Estratégia de marca e crescimento:** posicionamento, proposta de valor, mensagens, campanhas e plano de canais.
- **Conteúdo e distribuição de marketing:** calendário, briefings, copy, activos e adaptação por canal.
- **Aquisição e optimização:** experiências, funis, medição, análise de conversão e melhoria.

Uma pessoa/agente não deve aprovar automaticamente a própria campanha e declarar o seu sucesso. A análise deve usar dados observados, separar alcance de conversão e identificar limitações de atribuição.

Fluxo: pesquisa de audiência → estratégia → briefing → produção → revisão → aprovação humana quando pública → distribuição autorizada → medição → optimização.

#### C. Vendas e Desenvolvimento de Negócio
**Missão:** transformar procura em relações comerciais sustentáveis.

Capacidades que devem permanecer distintas:
- **Prospecção e mapeamento:** identificar organizações e contactos profissionais por fontes legítimas.
- **Qualificação:** verificar adequação, necessidade, capacidade de decisão, urgência e potencial.
- **Soluções e propostas:** traduzir necessidades em escopo, benefícios, pressupostos, preço proposto e condições.
- **Acompanhamento comercial:** organizar seguimentos, preparar reuniões e actualizar o estado da oportunidade.
- **Parcerias:** mapear parceiros e estruturar oportunidades de colaboração.

Fluxo: mercado-alvo → prospecção → validação dos dados → qualificação → descoberta → proposta → aprovação interna → negociação humana → decisão → integração do cliente.

Os agentes podem pesquisar, preparar documentos e recomendar condições. Não podem aceitar propostas, fixar compromissos vinculativos, assinar, prometer resultados ou enviar propostas finais sem autorização.

#### D. Criação e Produção
**Missão:** transformar estratégia e briefings em activos de comunicação e produtos media.

Capacidades:
- Direcção editorial e narrativa.
- Pesquisa factual e verificação de fontes.
- Roteiros, copy e textos.
- Direcção visual e design.
- Produção e edição de vídeo.
- Música, som e identidade sonora.
- Revisão técnica, direitos de utilização e controlo de qualidade dos activos.

Fluxo: pedido/briefing → pesquisa → conceito → roteiro → direcção visual/sonora → produção → revisão factual e técnica → aprovação → entrega ao canal de distribuição.

A produção deve manter proveniência de ficheiros, fontes, versões e direitos. Conteúdos públicos aguardam aprovação humana.

#### E. Produto, Tecnologia e Automação
**Missão:** criar e manter soluções úteis, seguras e sustentáveis.

Capacidades:
- Descoberta de problemas e requisitos.
- Desenho de produto e experiência.
- Arquitectura e desenvolvimento.
- Integrações e automações.
- Testes, segurança, fiabilidade e manutenção.
- Documentação técnica e gestão de versões.

Fluxo: problema validado → requisitos → desenho → implementação → testes → revisão → autorização de lançamento → monitorização.

Alterações em produção, acesso a dados, permissões, custos e integrações externas exigem políticas explícitas e aprovação adequada.

#### F. Atendimento e Sucesso do Cliente
**Missão:** responder com consistência, resolver problemas e preservar relações.

Capacidades:
- Recepção e classificação de pedidos.
- Respostas com base em informação aprovada.
- Diagnóstico e encaminhamento.
- Acompanhamento de casos e prazos.
- Recolha estruturada de feedback.
- Identificação de padrões de insatisfação e oportunidades de melhoria.

Fluxo: pedido → classificação → resposta autorizada ou escalonamento → resolução → confirmação → registo → análise de recorrência.

Não inventar políticas, preços, prazos, garantias ou compromissos. Casos sensíveis, reclamações graves e excepções passam para uma pessoa autorizada.

#### G. Operações e Administração
**Missão:** manter o trabalho organizado, previsível e rastreável.

Capacidades:
- Planeamento de capacidade e calendário.
- Coordenação de projectos e dependências.
- Gestão documental e procedimentos.
- Compras e controlo administrativo, sem executar pagamentos.
- Preparação de informação financeira para decisão humana.
- Registo de riscos, incidentes e decisões.

A função financeira permanece sob controlo humano. Agentes podem preparar análises, previsões e reconciliações a partir de dados autorizados, mas não movimentam fundos nem assumem obrigações.

#### H. Dados, Conhecimento e Desempenho
**Missão:** assegurar que a empresa aprende com dados fiáveis e mantém conhecimento recuperável.

Capacidades:
- Definição de métricas e fontes oficiais.
- Qualidade, consistência e actualização dos dados.
- Análise de desempenho por processo e equipa.
- Relatórios com metodologia e limitações.
- Gestão de conhecimento, decisões e lições aprendidas.
- Detecção de anomalias e alertas.

Nenhum indicador pode ser apresentado como real sem fonte, período, método e estado de validação.

#### I. Risco, Qualidade e Conformidade
**Missão:** verificar se o trabalho é correcto, seguro, legalmente prudente e adequado ao padrão da empresa.

Capacidades:
- Revisão independente de entregáveis.
- Verificação factual e de fontes.
- Controlo de qualidade editorial, comercial e técnico.
- Verificação de privacidade, direitos, segurança e conformidade.
- Classificação de risco e recomendação de mitigação.
- Registo de não conformidades e validação de correcções.

A revisão deve ser proporcional ao risco. O agente que produziu um entregável não deve ser o único responsável por aprovar a sua própria qualidade em tarefas críticas.

## 3. Responsabilidade e colaboração

Cada tarefa tem:
- **Um responsável final:** agente ou responsável operacional que responde pela conclusão.
- **Colaboradores:** agentes que produzem partes específicas.
- **Revisor:** entidade diferente do produtor quando o risco o exige.
- **Aprovador:** pessoa autorizada quando existe decisão reservada ao Fundador.
- **Consumidor seguinte:** equipa ou processo que recebe o entregável.

A colaboração é feita por entregáveis estruturados, não por conversas vagas. Cada passagem deve incluir contexto suficiente, resultado esperado, ficheiros/referências, decisões tomadas, questões em aberto e critérios de aceitação.

## 4. Contrato padrão de tarefa

Toda a tarefa operacional deve conter, no mínimo:

| Campo | Regra |
|---|---|
| Identificador | ID único e persistente |
| Objectivo | Resultado concreto a alcançar |
| Contexto | Origem, finalidade e informação relevante |
| Responsável | Um único responsável final |
| Colaboradores | Agentes e contributos esperados |
| Prioridade | Urgência e impacto, com justificação |
| Prazo | Data ou condição de conclusão |
| Dependências | Tarefas ou aprovações anteriores |
| Entradas | Dados, documentos e fontes autorizados |
| Entregável | Formato e conteúdo esperado |
| Aceitação | Critérios verificáveis |
| Risco | Nível e controlos necessários |
| Aprovação | Tipo de autorização necessária |
| Evidência | Resultado, testes, fontes e registos |
| Estado | Estado actual e motivo de bloqueio |

### Estados do trabalho
proposta → pronta → atribuída → em execução → em revisão → aguarda aprovação → concluída

Estados alternativos: bloqueada, rejeitada, cancelada e falhou.

Uma tarefa só fica concluída quando o entregável existe e os critérios de aceitação foram verificados. Uma tarefa à espera do Fundador não pode ser marcada como concluída. Uma falha deve guardar motivo, tentativas, evidência e próxima acção.

## 5. Fluxos transversais prioritários

### 5.1 Da oportunidade ao serviço
Inteligência identifica oportunidade → Estratégia avalia → Produto define solução → Vendas valida procura → Operações verifica capacidade → Fundador aprova investimento/compromisso → equipa executa → Dados mede resultados.

### 5.2 Da ideia ao conteúdo publicado
Marketing/Editorial formula objectivo → Inteligência pesquisa → Criação produz → Revisão verifica factos, direitos e qualidade → Fundador aprova publicação → Distribuição publica → Dados mede desempenho.

**Regra:** nenhum conteúdo passa para publicado sem aprovação humana registada e evidência da publicação efectivamente realizada.

### 5.3 Do potencial cliente ao cliente acompanhado
Prospecção identifica → Qualificação valida → Atendimento/Comercial descobre necessidade → Soluções prepara proposta → Fundador ou pessoa autorizada aprova condições → humano conduz a negociação e aceita o compromisso → Operações integra → Atendimento acompanha → Dados analisa retenção e satisfação.

### 5.4 Do problema à melhoria de produto
Atendimento/Dados identifica padrão → Inteligência confirma impacto → Produto define requisito → Tecnologia implementa → Qualidade testa → autoridade competente aprova lançamento → Dados acompanha efeitos.

## 6. Regras de autonomia e controlo

### Permitido dentro do escopo autorizado
- Pesquisar fontes acessíveis e registar referências.
- Preparar análises, rascunhos, briefings e propostas não vinculativas.
- Criar entregáveis internos.
- Executar testes em ambientes autorizados.
- Actualizar registos internos com trilho de auditoria.
- Delegar tarefas dentro das permissões atribuídas.
- Corrigir trabalho rejeitado e voltar a submetê-lo.

### Exige aprovação humana prévia
- Publicar ou enviar comunicação externa em nome da empresa.
- Contactar leads ou clientes em massa.
- Enviar proposta comercial final ou aceitar condições.
- Celebrar contratos, assumir compromissos ou dar garantias.
- Fazer pagamentos, compras ou activar serviços pagos.
- Alterar credenciais, permissões, políticas de segurança ou dados sensíveis.
- Lançar alterações críticas em produção.
- Usar dados pessoais fora da finalidade autorizada.

A aprovação deve estar associada à acção, ao conteúdo exacto, ao aprovador, à data e ao resultado. Aprovação genérica não autoriza alterações posteriores ao conteúdo aprovado.

## 7. Memória empresarial e fonte de verdade

A memória deve ser organizada por finalidade:
- **Estratégia:** objectivos, posicionamento, prioridades e decisões do Fundador.
- **Mercado:** pesquisas, fontes, hipóteses e validade temporal.
- **Clientes/CRM:** dados mínimos autorizados, interacções e estado comercial.
- **Produção:** briefings, versões, activos e direitos.
- **Operações:** tarefas, procedimentos, incidentes e decisões.
- **Produto/Tecnologia:** requisitos, arquitectura, alterações e testes.
- **Métricas:** definições, fontes, períodos e resultados.

Cada registo deve indicar origem, data, responsável, nível de confiança, validade e restrições de acesso. Informação não verificada fica marcada como hipótese, nunca como facto.

O Notion poderá ser uma interface de documentação e conhecimento, mas não deve ser automaticamente tratado como base transaccional nem como substituto do registo operacional. A fonte de verdade de cada tipo de dado será definida na Fase 2, antes das integrações.

## 8. Indicadores de desempenho

Os indicadores devem medir resultados, não volume artificial de actividade.

- **Inteligência:** percentagem de recomendações com fontes verificáveis; tempo até decisão; hipóteses validadas.
- **Marketing:** leads qualificados, conversão por canal, custo por resultado quando aplicável, desempenho por campanha.
- **Vendas:** oportunidades qualificadas, taxa de passagem entre etapas, propostas aceites, ciclo comercial e receita efectivamente recebida.
- **Criação:** entregas aceites à primeira revisão, tempo de produção, erros factuais/direitos e desempenho dos activos.
- **Produto/Tecnologia:** requisitos concluídos, defeitos, disponibilidade, falhas e tempo de recuperação.
- **Atendimento:** tempo de primeira resposta, resolução, reabertura e satisfação recolhida.
- **Operações:** cumprimento de prazos, tarefas bloqueadas, retrabalho e capacidade.
- **Dados/Conhecimento:** frescura, completude, consistência e rastreabilidade.
- **Qualidade/Conformidade:** não conformidades, reincidência, cobertura de revisão e incidentes.

Nenhuma meta numérica será inventada nesta fase. As metas serão estabelecidas depois de existir uma linha de base real.

## 9. Critérios para criar, dividir, fundir ou retirar agentes

Criar ou dividir uma função quando:
- Existe uma competência especializada que não pode ser executada com qualidade pelo agente actual.
- Há volume ou concorrência de tarefas que justifica paralelismo.
- A separação reduz risco ou cria revisão independente.
- A função tem entregável, critérios de aceitação e procura recorrente.

Fundir ou retirar uma função quando:
- O trabalho é duplicado.
- Não existe procura operacional comprovada.
- O agente não tem autoridade, ferramentas ou dados para executar.
- O custo e a complexidade superam o valor produzido.
- A função pode ser tratada como capacidade partilhada sem perda de controlo.

Cada agente deve ter uma ficha operacional com missão, limites, competências, entradas, saídas, ferramentas autorizadas, critérios de qualidade, escalonamento e métricas. Uma instrução de sistema isolada não constitui prova de competência ou execução.

## 10. Plano de conclusão da Fase 1

A Fase 1 considera-se concluída quando forem aprovados:
1. Mapa de domínios e responsabilidades.
2. Catálogo de processos prioritários e respectivas etapas.
3. Matriz de responsabilidade e aprovações.
4. Contrato padrão de tarefa e entregável.
5. Regras de colaboração e passagem de trabalho.
6. Políticas de autonomia, risco e controlo.
7. Modelo de memória e fontes de verdade.
8. Indicadores e critérios de criação/evolução de agentes.

**Próximo trabalho após validação:** transformar este modelo em especificações operacionais por processo, começando pelos fluxos de marketing, vendas e produção de conteúdo. Só depois se traduzem essas especificações em agentes, tabelas, filas, eventos e integrações técnicas.
