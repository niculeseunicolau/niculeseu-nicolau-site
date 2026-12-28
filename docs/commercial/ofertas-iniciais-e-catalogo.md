# Pechoty Entertainment — Ofertas Iniciais e Apresentação Institucional

**Estado:** Rascunho interno — `PENDENTE DO FUNDADOR` (nenhum preço, custo, margem, SLA ou compromisso comercial aprovado).  
**Fonte oficial:** [.agents/knowledge/pechoty-operational-truth.md](../../.agents/knowledge/pechoty-operational-truth.md).  
**Mercado-alvo inicial:** Angola e mercados lusófonos (operação digital).  
**Regra financeira:** zero invenção de preços, clientes, resultados, depoimentos ou certificações. Onde faltar definição comercial, consta `[Por aprovar pelo Fundador]`.

---

## 1. Apresentação Institucional (Modelo Pronto para Revisão)

> **Pechoty Entertainment — AI Office & Soluções Digitais**  
> Sediada em Luanda, Angola, com actuação digital global.  
>
> A Pechoty Entertainment apoia empresas, profissionais independentes e marcas a organizar a sua operação comercial, pesquisa de mercado, produção editorial e atendimento inicial com fluxos estruturados assistidos por Inteligência Artificial — sempre sob supervisão e aprovação humana.
>
> **O nosso método:** cada projecto segue um ciclo rastreável: briefing → planeamento → execução com ferramentas autorizadas → verificação de qualidade → revisão humana → entrega documentada.
>
> **O que não prometemos:** resultados de vendas garantidos, crescimento milagroso de seguidores, publicação automática não autorizada ou uso de dados sem consentimento.
>
> *Estado de clientes/provas comerciais:* Informação não confirmada na base oficial; encaminhando para validação.

---

## 2. Três Ofertas Comerciais Iniciais (Limitadas a Capacidades Verificadas)

Todas as três ofertas correspondem às linhas já criadas em estado `pending_founder_approval` na migração aditiva `0048_enterprise_crm.sql` (`crm_services`).

### Oferta 1 — Organização Comercial e Qualificação de Leads (CRM Inteligente)
- **Código interno:** `crm_qualificacao_leads`
- **Perfil de cliente ideal (hipótese a validar):** PMEs, prestadores de serviços e equipas comerciais em Angola que recebem pedidos por vários canais (website, WhatsApp, email, redes sociais) sem funil estruturado ou histórico centralizado.
- **Problema que resolve:** perda de contactos, duplicação de leads, falta de critérios claros de priorização e ausência de rastreio de seguimento.
- **Âmbito incluído (executável com o sistema actual):**
  1. Diagnóstico do processo comercial actual.
  2. Estruturação de etapas do funil (descoberta → qualificação → proposta → negociação → ganho/perdido).
  3. Critérios explícitos e auditáveis de qualificação (lead scoring determinístico com evidência).
  4. Regras de deduplicação e consentimento de contactos.
  5. Guiões internos de qualificação e proposta em rascunho.
  6. Relatório de entrega e aceitação.
- **Fora do âmbito:** envio automático de mensagens em massa, compra de listas de contactos, fechamento de vendas ou garantia de conversão.
- **Agentes envolvidos:** `MOTHER` (coordenação), `SALES` (qualificação e guiões), `OPERATIONS` (processo e CRM), `ANALYST` (critérios e métricas), `ADMIN` (documentação).
- **Campos comerciais pendentes:**
  - Preço aprovado: `[Por aprovar pelo Fundador]` (`approved_price_minor = NULL`)
  - Custos estimados: `[Por aprovar pelo Fundador]`
  - Margem alvo: `[Por aprovar pelo Fundador]`
  - Prazo de entrega / SLA: `[Por aprovar pelo Fundador]`
  - Moeda / condições de pagamento: `[Por aprovar pelo Fundador]` (padrão técnico `AOA`)

### Oferta 2 — Pesquisa de Mercado e Pacote Editorial Assistido por IA
- **Código interno:** `pesquisa_editorial_assistida`
- **Perfil de cliente ideal (hipótese a validar):** marcas, empresas de serviços, criadores profissionais e negócios digitais lusófonos que precisam de consistência editorial e pesquisa estruturada com fontes reais.
- **Problema que resolve:** produção de conteúdo improvisada, sem pesquisa documental verificada nem alinhamento entre gancho, valor, legenda e CTA.
- **Âmbito incluído (executável com ferramentas verificadas/autorizadas quando quota gratuita confirmada):**
  1. Brief de pesquisa com fontes públicas e datas verificadas (`web.search` / `web.extract` sujeito a fair-use keyless ou autorização).
  2. Calendário editorial sugerido em rascunho.
  3. Guiões curtos no formato operacional (`0–3s` gancho, `3–8s` promessa, `8–45s` três passos práticos, `45–60s` fecho/CTA).
  4. Legendas SEO, hashtags e 3 palavras-chave de referência visual por peça.
  5. Prompts originais de imagem e vídeo para produção assistida (nota: geração directa de imagem/vídeo no Worker permanece bloqueada).
  6. Variação opcional de tráfego pago em rascunho (`needs_human_review`, sem orçamento nem activação).
- **Fora do âmbito:** publicação automática em redes sociais, compra de tráfego pago, renderização final de vídeo, licenciamento de músicas/imagens de terceiros.
- **Agentes envolvidos:** `MOTHER` (coordenação), `SCOUT` e `RESEARCH` (pesquisa e verificação de fontes), `MARKETING` (estratégia e calendário), `CREATOR` (copy e guiões), `PRODUCER` (storyboard e pacote audiovisual `prepared_not_rendered`), `ANALYST` (controlo de qualidade).
- **Campos comerciais pendentes:**
  - Preço aprovado: `[Por aprovar pelo Fundador]`
  - Custos estimados / quota: `[Por aprovar pelo Fundador]`
  - Volume mensal de peças: `[Por aprovar pelo Fundador]`
  - Prazo de entrega / SLA: `[Por aprovar pelo Fundador]`

### Oferta 3 — Atendimento Inicial Assistido e Estruturação de Processos
- **Código interno:** `atendimento_assistido_processos`
- **Perfil de cliente ideal (hipótese a validar):** clínicas, escritórios, prestadores de serviços locais e empresas com volume recorrente de perguntas repetitivas e marcações que necessitam de triagem organizada e revisão humana.
- **Problema que resolve:** atrasos em triagem inicial, respostas inconsistentes e falta de documentação de escalonamento e consentimento.
- **Âmbito incluído:**
  1. Mapeamento de fluxos de triagem e escalonamento humano.
  2. Base documental de respostas aprovadas (`knowledge_items` / Markdown).
  3. Estrutura de workspace de cliente, horários e serviços no módulo existente.
  4. Checklist de consentimento, privacidade e retenção de dados.
  5. Relatório de entrega e critérios de aceitação.
- **Fora do âmbito:** respostas automáticas sem revisão humana, aconselhamento médico/jurídico/financeiro, envio automático WhatsApp (canal Meta depende de conta verificada, migração `0044`, Secrets e aprovação separada).
- **Agentes envolvidos:** `MOTHER` (coordenação), `SUPPORT` (triagem e base de respostas), `COMMUNITY` (experiência e pós-venda), `OPERATIONS` (SOP e fluxos), `ADMIN` (conformidade documental).
- **Campos comerciais pendentes:**
  - Preço aprovado: `[Por aprovar pelo Fundador]`
  - Custos estimados: `[Por aprovar pelo Fundador]`
  - Prazo de entrega / SLA: `[Por aprovar pelo Fundador]`
  - Requisitos de integração externa: `[Por validar caso a caso pelo Fundador]`

---

## 3. Fluxo Operacional Comercial (10 Etapas)

1. Pesquisa de sectores e problemas empresariais (`SCOUT`, `RESEARCH`).
2. Definição do perfil de cliente ideal (hipóteses explícitas, sem inventar estatísticas).
3. Levantamento de oportunidades com fontes reais e data de consulta.
4. Enquadramento no catálogo de serviços (`crm_services`) e verificação de capacidade real.
5. Elaboração de proposta comercial em rascunho (`crm_proposals`, estado `draft`).
6. Estimativa de esforço, custos, margem e prazo (`[Por aprovar pelo Fundador]`).
7. Registo estruturado no CRM (`crm_accounts`, `crm_contacts`, `crm_opportunities`, `crm_activities`).
8. Preparação do plano de execução pela `MOTHER` (após aprovação do Fundador).
9. Entrega e controlo de qualidade independente (`ANALYST` / `ADMIN` + revisão humana).
10. Registo de aceitação, pós-venda e lições aprendidas (`crm_post_sale_records`).

> **Portão obrigatório:** nenhum agente contacta prospectos, envia propostas, publica campanhas ou assume compromissos comerciais sem aprovação explícita do Fundador no momento da acção.
