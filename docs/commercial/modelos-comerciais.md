# Pechoty Entertainment — Modelos Comerciais, Diagnóstico, Onboarding e Aceitação

**Estado:** Modelos internos — `PENDENTE DO FUNDADOR` (preços, prazos e condições jurídicas exigem revisão e aprovação do Fundador antes de qualquer uso externo).

---

## 1. Modelo de Diagnóstico de Cliente

- **Empresa / Conta:** `[Nome]`
- **Sector / Localização:** `[Sector · Cidade/País]`
- **Dimensão:** `[solo / micro / small / medium / large / enterprise]`
- **Contacto principal e cargo:** `[Nome · Cargo]`
- **Consentimento para registo e contacto:** `[unknown / granted / withdrawn · versão do aviso · data]`
- **Canal de origem:** `[Origem / UTM se aplicável]`
- **Objectivo declarado pelo cliente:** `[Resumo factual]`
- **Problemas observados (separar factos de hipóteses):**
  - Factos confirmados: `[...]`
  - Hipóteses a validar: `[...]`
- **Processos / canais actuais:** `[Website, email, WhatsApp, redes, CRM actual]`
- **Oferta recomendada da Pechoty:** `[Código em crm_services]`
- **Riscos e dependências:** `[Integração externa? Consentimento? Quota? Prazo?]`
- **Próximo passo sugerido:** `[Acção interna]` — Responsável: `[Agente/Humano]`

---

## 2. Modelo de Proposta Comercial (Versão `vN` — Rascunho Interno)

- **Identificador / Versão:** `crm_proposals` · `v[N]` · Estado: `draft` (só segue após `approved_for_send` pelo Fundador)
- **Cliente / Conta:** `[Nome da empresa]`
- **Validade da proposta:** `[Data — por aprovar pelo Fundador]`
- **Resumo executivo:** `[Problema → Solução proposta → Evidência disponível (sem métricas inventadas)]`
- **Âmbito incluído:** `[Lista objectiva]`
- **Entregáveis concretos:** `[Lista verificável com formato]`
- **Exclusões explícitas (fora do âmbito):** `[Ex.: publicação automática, compra de anúncios, integrações sem conta verificada, garantia de vendas]`
- **Investimento e condições:**
  - Valor proposto: `[Por aprovar pelo Fundador]` (`AOA` / outra moeda explicitada)
  - Custos estimados internos: `[Por aprovar pelo Fundador]`
  - Margem estimada: `[Por aprovar pelo Fundador]`
  - Condições de pagamento: `[Por aprovar pelo Fundador]`
- **Prazo e SLA:** `[Por aprovar pelo Fundador]`
- **Responsabilidades do cliente:** `[Acesso a materiais licenciados, aprovações, pontos de contacto]`
- **Proteção de dados e direitos:** `[Minimização, finalidade, retenção, direitos de uso e revisão]`
- **Aprovação interna:** `[ ] Revisto por OPERATIONS/ADMIN · [ ] Aprovado pelo Fundador (não enviado automaticamente)`

---

## 3. Fluxo de Onboarding de Cliente Activo

1. **Aprovação comercial:** proposta em estado `accepted` e negócio `won` confirmados exclusivamente pelo Fundador.
2. **Criação/activação de workspace:** registo isolado em `client_workspaces` e ligação `workspace_id` em `crm_accounts`.
3. **Validação de consentimento e privacidade:** base legal (`contract`), versão do aviso e política de retenção registadas.
4. **Registo de serviços e horários:** `workspace_services` e `workspace_business_hours` (se aplicável).
5. **Canais:** apenas activar canais tecnicamente verificados; manter WhatsApp/redes em `pending_setup` até verificação real.
6. **Briefing de arranque:** criar `crm_post_sale_records` (`record_type='onboarding'`) e tarefas internas com dependências via `MOTHER`.
7. **Reunião de alinhamento:** registada em `crm_activities` (`activity_type='meeting'`).

---

## 4. Modelo de Relatório de Entrega e Aceitação

- **Cliente / Projecto / Oportunidade:** `[Referência]`
- **Período / Versão entregue:** `[Datas e versão]`
- **Entregáveis concluídos e evidência:**

| Entregável | Formato / Local | Evidência técnica / ID | Estado |
|---|---|---|---|
| `[Nome]` | `[Markdown / CRM / Pack]` | `[ID de tarefa / documento / commit]` | `[verificado / pendente]` |

- **O que não foi executado (e motivo):** `[Ex.: publicação externa aguarda aprovação; integração X bloqueada]`
- **Critérios de aceitação verificados:** `[Lista objectiva]`
- **Pendências ou acções do cliente/Fundador:** `[Dono · Dependência · Critério de fecho]`
- **Registo de satisfação (opcional, real):** `[1–5 após resposta efectiva do cliente]`
- **Decisão de aceitação:** `[ ] Aguarda revisão · [ ] Aceite · [ ] Ajustes solicitados`
