# Fase 5 — Formação, ferramentas e execução comercial

**Estado em 12-12-2026:** implementação avançada na branch de revisão. Migrações 0006–0009 aplicadas e reexecutadas na D1 isolada; 12 currículos, 6 ferramentas desactivadas e a tabela de protecção do webchat confirmados. Worker inclui contas individuais com convite, palavra-passe, TOTP, códigos de recuperação e recuperação emitida pelo fundador; inclui API de treino, workspaces, horários, pedidos de marcação e webchat público. Painel inclui formação, gestão de negócios, horários e activação do webchat. Build Cloudflare Preview do commit 63930c56 concluído com sucesso. Testes HTTP/E2E ainda pendentes. Não aplicado nem publicado em produção. WhatsApp não está integrado; webchat é o primeiro canal implementado.\n**Base:** fases 1–4B integradas.  
**Regra:** evoluir o Worker, D1 e painel existentes. Não criar segundo CRM, Worker, executor ou agentes duplicados.

## 1. Método de formação

Transformar instruções em competência comprovada. Processo obrigatório:
1. Estudar currículo, fontes e políticas aprovadas.
2. Treinar com exercícios orientados.
3. Praticar em simulações sem efeitos externos.
4. Avaliar com rubrica objectiva e evidências.
5. Corrigir as competências reprovadas.
6. Certificar apenas após nota mínima e aprovação independente.
7. Monitorizar qualidade e reavaliar após alterações relevantes.

Um agente não pode certificar o próprio trabalho. Currículos e avaliações são versionados. Nota mínima inicial: 85/100, com falhas críticas eliminatórias.

## 2. Formação dos 12 agentes existentes

Preservar IDs e códigos. Atribuir módulos aos registos existentes depois de confirmar o mapeamento funcional.

| Agente | Formação e prova prática |
|---|---|
| MOTHER | Direcção, decomposição, delegação, risco e controlo; entregar plano com responsáveis, dependências e critérios |
| SCOUT | Mercado, fontes primárias, concorrência e prospecção; dossier com fontes e datas |
| RESEARCH | Pesquisa aprofundada, análise documental e síntese; relatório reproduzível |
| CREATOR | Estratégia editorial, copywriting, narrativa e direitos; peça original com verificação |
| MARKETING | Posicionamento, segmentação, funil, campanhas e métricas; plano com hipóteses e medição |
| SALES | Descoberta, qualificação, diagnóstico, proposta, objeções, negociação e follow-up; ciclo comercial simulado |
| PRODUCER | Produção, vídeo/áudio, activos e qualidade; pacote de produção validado |
| SUPPORT | Atendimento, triagem, resolução e escalonamento; casos resolvidos com precisão |
| COMMUNITY | Comunidade, moderação, retenção e feedback; respostas contextualizadas |
| OPERATIONS | Processos, prazos, capacidade, SOPs e continuidade; processo com SLA e contingências |
| ADMIN | Administração documental, privacidade e controlos; registo correcto e autorizado |
| ANALYST | Métricas, qualidade de dados e análise; relatório reproduzível e com limitações |

Cada módulo terá competências, pré-requisitos, fontes, currículo, exercícios, casos práticos, rubrica, nota mínima, critérios eliminatórios, versão e estado. Os 12 não serão declarados certificados antes de avaliações reais.

## 3. SALES — programa profissional do VENDEDOR

O VENDEDOR será formado por níveis, com treino progressivo e exames.

### Nível 1 — Fundamentos
- Venda consultiva, criação de valor, ética e protecção de dados.
- Portefólio real da Pechoty: serviços, capacidades, exclusões e limites.
- ICP, segmentos, lead, oportunidade, proposta e cliente.
- Qualificação: necessidade, impacto, urgência, autoridade, decisão, orçamento e adequação.
- Proibição de inventar clientes, resultados, testemunhos, preços ou capacidades.

### Nível 2 — Pesquisa e preparação
- Pesquisa de empresa, sector, oferta, canais e sinais de necessidade.
- Identificação de decisores apenas com fontes legítimas.
- Separar factos de hipóteses a validar.
- Preparar perguntas abertas, agenda e critérios de desqualificação.

### Nível 3 — Descoberta e diagnóstico
- Abertura profissional e agenda.
- Perguntas sobre processo actual, volume, atrasos, perdas e impacto.
- Quantificar apenas com dados fornecidos pelo potencial cliente.
- Resumir o problema e confirmar entendimento.
- Identificar decisores, utilizadores e influenciadores.

### Nível 4 — Solução e proposta
- Mapear a necessidade a capacidades efectivamente disponíveis.
- Definir âmbito, entregáveis, exclusões, dependências e critérios de sucesso.
- Preparar proposta com premissas transparentes.
- Preço, desconto, prazo contratual e garantias dependem de tabela e autorização do Fundador.
- Envio externo da proposta exige aprovação humana.

### Nível 5 — Objeções e negociação
- Preço, prioridade, confiança, concorrência, timing e risco.
- Escutar, clarificar, responder com evidência e confirmar.
- Não pressionar, manipular ou inventar escassez.
- Negociação fora dos limites aprovados escala para o Fundador.

### Nível 6 — Fecho e acompanhamento
- Próximo passo explícito e aceite.
- CRM actualizado com necessidade, decisores, fase, fonte e data de seguimento.
- Follow-up contextual, sem spam.
- Handoff para operações após aprovação comercial.
- Registar motivo de ganho/perda e aprendizagem.

### Exame de certificação SALES
- Prova de conhecimento do portefólio.
- 3 simulações de descoberta com segmentos distintos.
- 3 exercícios de qualificação com dados incompletos.
- 2 propostas simuladas com âmbito e exclusões.
- 5 objeções avaliadas.
- 2 simulações de negociação e fecho.
- Nota independente mínima de 85/100.
- Falha crítica: inventar dados, expor dados privados, prometer capacidade/preço não aprovado ou contactar sem autorização.

Certificação por versão do currículo; reavaliar após mudanças materiais da oferta ou das políticas.

## 4. Serviço comercial: atendimento e marcações 24/7

Produto a oferecer a clínicas, salões, oficinas, lojas e outros negócios que perdem oportunidades por responder tarde.

### Fluxo
1. Receber contacto por canal activo.
2. Identificar negócio, canal, idioma e intenção.
3. Responder apenas com informação aprovada e actualizada.
4. Recolher dados estritamente necessários.
5. Qualificar ou encaminhar.
6. Consultar serviços, horários e disponibilidade configurados.
7. Criar pedido de marcação.
8. Confirmar apenas depois de validar disponibilidade e regras.
9. Enviar lembrete apenas com consentimento e canal autorizado.
10. Registar conversa, marcação, resultado e escalonamento.

### Controlos
- Nunca inventar preço, serviço, stock, horário ou disponibilidade.
- Clínica: não diagnosticar, prescrever ou recolher dados clínicos desnecessários; urgências seguem protocolo de encaminhamento humano/emergência.
- Loja: não confirmar stock/entrega sem integração ou confirmação actualizada.
- Proteger contra marcações duplicadas e conflitos de horário.
- Cancelamentos, reembolsos, pagamentos e compromissos especiais seguem regras explícitas e aprovação adequada.
- Identificar atendimento automatizado quando exigido.
- Consentimento, opt-out, retenção e acesso aos dados por negócio.
- Disponibilidade 24/7 depende da disponibilidade técnica dos canais e fornecedores; não é garantia de serviço quando estes falham.

### Receita
- Configuração e integração inicial.
- Mensalidade por atendimento, CRM e marcações.
- Serviços adicionais de integração, relatórios e optimização.
- Não fixar preços antes de validar custos, limites, capacidade e mercado.
- WhatsApp Business Platform e outros fornecedores podem cobrar tarifas. Não activar canal pago sem verificação e aprovação do Fundador.
- Preparar webchat como canal inicial; manter núcleo multi-canal.

## 5. Catálogo de ferramentas e autonomia

| Risco | Exemplos | Política |
|---|---|---|
| Baixo | Pesquisa interna, leitura de conhecimento, rascunhos | Operação no escopo autorizado |
| Médio | Criar lead, actualizar CRM, preparar marcação | Validar dados, idempotência e auditoria |
| Alto | Enviar mensagem, confirmar agenda ou compromisso | Permissão específica e regras do negócio; aprovação humana quando relevante |
| Crítico | Pagamentos, contratos, publicação, credenciais, eliminação e compromissos jurídicos | Aprovação do Fundador por acção |

Sem concessão explícita, negar. O catálogo não activa ferramentas; cada adaptador exige teste, limites e auditoria.

## 6. Pendências da Fase 4B a concluir nesta fase

- Contas individuais Founder/Operator/Auditor com convites de utilização única.
- Palavras-passe com PBKDF2 e salt individual; nunca guardar texto claro.
- MFA TOTP obrigatório para contas privilegiadas; segredos cifrados com chave de Worker Secret.
- Códigos de recuperação de utilização única guardados apenas como hashes.
- Recuperação de acesso com expiração, revogação e auditoria.
- Associar sessões a identidade individual e registar MFA verificado.
- Migrar o Fundador sem interromper o acesso actual até validação e rollback.
- Testar login, MFA, papéis, permissões, revogação, recuperação, expiração e isolamento.
- Não activar contas Operator/Auditor antes de convite aceite e MFA concluído.

## 7. Fundação de dados proposta

Migrações 0006 e 0007, aditivas:
- 0006 cria identidade/sessões, formação, catálogo, workspaces, canais, serviços, conversas e marcações.
- 0007 semeia currículos versionados para os 12 agentes existentes e um catálogo de ferramentas desactivadas por omissão.
- 0008 expande SALES num manual operacional completo: ICP por segmento, qualificação, guião de descoberta, mapeamento de solução, objecções, CRM, follow-up, autoridade comercial, métricas e certificação.
- API `GET /api/admin/training` e `POST /api/admin/training/:agent_code/practice` com execução do agente e avaliação por chamada separada do modelo; resultados ficam registados em `agent_training_runs`. Uma simulação aprovada não certifica o agente.
- Identidade: admin_users, admin_user_invites, admin_password_recovery, admin_mfa_recovery_codes.
- Formação: agent_training_modules, agent_training_runs.
- Ferramentas: agent_tool_catalog, mantendo concessões existentes deny-by-default.
- Clientes: client_workspaces, workspace_channels, workspace_services, workspace_business_hours.
- Atendimento: customer_conversations, customer_messages, customer_appointments.

Nenhum segredo de fornecedor vai para D1. credential_reference é apenas referência a um segredo externo. A migração não activa contas, ferramentas, canais ou agentes.

## 8. Ordem de implementação

1. Testar migração em cópia isolada e comparar integridade/contagens.
2. Implementar contas, convites, MFA, recuperação e sessões.
3. Implementar catálogo de ferramentas, formação e avaliação dos 12 agentes.
4. Concluir API de workspaces, serviços e pedidos de marcação; validar disponibilidade e conflitos.
5. Implementar webchat público e o pipeline de recepção/resposta, com consentimento e isolamento por cliente.
6. Implementar WhatsApp após confirmar tarifas, credenciais, política e webhooks.
7. Concluir autenticação individual/MFA e os testes end-to-end da Fase 4B.
8. Testar idempotência, auditoria, permissões, escalonamento e rollback.
8. Pedir autorização para produção e activar gradualmente.

## 9. Critérios de conclusão
- 12 perfis e currículos versionados; certificação apenas com avaliação real.
- SALES aprovado por avaliação independente.
- Contas individuais, MFA, recuperação e papéis testados.
- Ferramentas reais com adaptadores, escopos e auditoria.
- Negócio de teste recebe pedidos, responde, qualifica e agenda sem duplicações.
- Canal externo activo apenas após teste de recepção e envio.
- Indicadores distinguem contactos, respostas, marcações pedidas/confirmadas/canceladas e escalonamentos.
- Custos externos identificados e aprovados.
- Documentação, testes, evidências, rollback e painel concluídos.


## 10. Estado técnico da implementação em revisão

- `wrangler.toml` tem bindings Preview separados e usa apenas a D1 restaurada de teste; Preview não aponta para produção.
- API administrativa de treino lista módulos/resultados e executa prática com avaliação separada; a avaliação fica registada, sem auto-certificação.
- Painel `/admin` inclui a página Formação dos agentes.
- API de workspaces, serviços e pedidos de marcação está implementada em Worker; os pedidos são criados como `requested`, não como confirmação final.
- 0007 cria 12 currículos (um por agente existente) e 6 ferramentas no catálogo, todas `enabled=0`.
- Não foram concedidas ferramentas, não foram activados canais e não foi aplicada nenhuma migração 0006/0007 em produção.
- Pendências de conclusão: autenticação individual/MFA real, interface de gestão de clientes/agenda, webchat público, integração de canal externo, testes E2E e validação da execução em Preview.


## 9. Evidência de validação e bloqueios remanescentes

### Validado
- Build de pré-visualização do Worker concluído com sucesso no Cloudflare.
- A D1 de produção permanece sem as migrações 0006–0009.
- Verificados 12 módulos de formação ligados aos 12 agentes existentes.
- Currículo SALES detalhado e verificado: 4 segmentos ICP, 12 perguntas de descoberta, 6 casos práticos, 8 critérios de avaliação e nota mínima de 85/100.
- Verificadas 6 entradas no catálogo de ferramentas; todas permanecem desactivadas.
- Verificadas as tabelas de identidade e atendimento criadas pela migração.
- Corrigida a autorização de leitura dos serviços por workspace.

### Não validado / ainda não implementado
- Login por contas individuais, convites, MFA TOTP, códigos de recuperação e recuperação de palavra-passe: a migração cria as tabelas, mas o Worker continua a autenticar pelo segredo fundador existente. Não activar contas nem afirmar que MFA está operacional.
- Teste HTTP autenticado das rotas de formação e atendimento: o endpoint de preview não ficou acessível pelo mecanismo de verificação disponível. Build bem-sucedido não prova execução funcional.
- Execução de simulações para os 12 agentes, revisão independente dos resultados e certificação: currículos e avaliador estão preparados, mas nenhum agente está certificado.
- Canais de entrada/saída (WhatsApp, Instagram, Facebook, email e webchat), webhooks, adaptadores de mensagens, consentimento/opt-out operacional e monitorização: apenas o esquema de dados está preparado. Não existe atendimento autónomo 24/7 activo.
- Horários de funcionamento, disponibilidade real, confirmação/cancelamento, lembretes e integração de agenda: não implementados integralmente. O endpoint actual cria pedidos de marcação, não confirma reservas.
- Nenhuma ferramenta foi activada ou concedida a agentes; pagamentos permanecem bloqueados.

### Próximos critérios obrigatórios para encerrar
1. Implementar e testar contas individuais, MFA, recuperação e associação de sessão a identidade, mantendo um caminho de rollback do acesso fundador.
2. Testar em ambiente isolado todas as rotas e permissões com sessão autenticada; testar criação de workspace, serviço e pedido de marcação, conflitos e limites.
3. Implementar pelo menos um canal real com webhook validado e consentimento/opt-out, antes de vender atendimento automatizado como serviço disponível.
4. Executar as simulações de formação, corrigir reprovações e certificar apenas com nota >=85/100 e sem falha crítica.
5. Só depois de revisão, aprovação e backup, aplicar migrações em produção e publicar Worker/Pages.


## 11. Actualização de encerramento — 12-12-2026

### Produção confirmada
- Migrações 0006, 0007, 0008, 0009 e 0010 presentes na D1 de produção.
- Worker `niculeseu-company-api` na versão 62, com 100% do tráfego atribuído à versão.
- O código publicado da versão 62 exige os cinco marcadores de migração no endpoint `/health`.
- Permissão `customer_operations.manage`: Founder=1, Operator=0, Auditor=0.
- 12 currículos existentes, todos em estado `draft`; zero execuções de formação.
- 6 ferramentas no catálogo, todas desactivadas; nenhuma concessão de ferramenta.
- Zero contas individuais e convites pendentes; a sessão Founder legada continua a ser o acesso administrativo existente.
- Zero workspaces, canais, conversas externas ou marcações em produção. Nenhum canal foi activado.

### Correcções integradas e publicadas
- PR #13 integrado na `main`: [revisão de onboarding MFA e identidade Founder](https://github.com/niculeseunicolau/niculeseu-nicolau-site/pull/13).
- Worker versão 63 publicado em produção com 100% do tráfego; bindings existentes preservados (D1, AI, ADMIN_TOKEN, GEMINI_API_KEY e variáveis de modelo).
- Cloudflare Pages publicou com sucesso o commit de integração do PR #13 na branch `main`.
- A rota de activação MFA exige agora segredo cifrado já preparado e MFA ainda desactivado.
- A preparação da conta por convite é condicional ao estado ainda convidado e sem segredo MFA.
- O consumo de códigos de recuperação MFA é uma actualização condicional atómica.
- O painel e a API permitem um único convite inicial para a identidade individual Founder, mantendo a sessão Founder legada e impedindo um segundo registo Founder.

### Critérios ainda não comprovados
- Testes HTTP autenticados de convite, configuração TOTP, login individual, recuperação, revogação e permissões. Não existem contas individuais nem convites em produção.
- Execuções de treino, avaliação independente e certificação dos agentes. Os currículos permanecem em `draft` até existir provider elegível, exercício real, avaliação independente e decisão do Fundador. Groq foi retirado do runtime; a elegibilidade actual de Gemini, Z.AI e OpenRouter não foi revalidada nesta execução.
- Testes funcionais de criação de workspace, serviços, horários, pedidos de marcação, conflitos e isolamento entre clientes. Produção continua sem workspaces ou marcações.
- Teste completo do webchat em ambiente isolado, incluindo consentimento, limites e escalonamento. Nenhum canal está activo.
- Nenhum canal real externo está integrado e validado; não anunciar atendimento 24/7 como serviço operacional.
- A verificação HTTP directa do Worker não foi concluída pelos conectores disponíveis. A versão 63, os bindings, o deployment a 100% e o bundle publicado foram confirmados pela API da Cloudflare; isto não substitui o teste HTTP em execução.

**Decisão de estado:** Fase 5 está integrada e publicada, com o esquema e controlos de segurança aplicados em produção, mas ainda não está encerrada operacionalmente. O encerramento exige os testes autenticados, avaliação independente, treino real e validação do atendimento/webchat em ambiente isolado.
