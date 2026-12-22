# P0 — Base de verdade comercial da Pechoty

Data de auditoria: 2026-12-22
Âmbito: reconciliação documental e leitura de snapshot D1 isolado; sem alteração da D1 de produção, sem aprovação de conteúdo e sem publicação.

## 1. Fontes e estado observado

- O `README.md` descreve a Pechoty como plataforma operacional interna, com 12 agentes empresariais, um especialista pessoal separado e autoridade final do Fundador.
- A migração `0013_founder_reviewable_company_knowledge.sql` criou o perfil empresarial inicial como `draft`, explicitamente sujeito a revisão do Fundador.
- A consulta read-only inicial à D1 de produção confirmou dois registos `company_profile` arquivados e zero registos em `operational_memory`. Após autorização explícita do Fundador, o Manual de Verdade Operacional foi recuperado como versão 2 em `draft`, preservando a versão 1 no histórico. O perfil empresarial inicial continua arquivado.
- A D1 de produção contém 25 entradas em `platform_service_catalog`, mas os tipos existentes são `tool`, `database` e `data_service`; não é o catálogo de serviços comerciais vendidos pela Pechoty.
- A D1 de produção confirma uma conta Founder activa com MFA activado e 12 registos de identidade de sessão ligados a essa conta; 11 sessões cumprem os critérios temporais e de revogação no momento da consulta. Isto não identifica o cookie actualmente usado no browser.
- O manual de verdade operacional foi fornecido pelo Fundador em 15-12-2026, mas o registo está arquivado e a sua versão indica que aguardava aprovação autenticada. Por isso, não é injectado como conhecimento aprovado aos agentes.

## 2. Catálogo de áreas de serviço documentado pelo Fundador

O manual arquivado identifica estas quatro áreas. São aqui preservadas como **propostas documentadas para revisão**, não como promessa de capacidade, disponibilidade ou contratação:

1. **Marketing Digital & Produção de Conteúdo com IA** — pesquisa de tendências, roteiros, peças visuais/vídeo e gestão estratégica de canais.
2. **Prospecção Comercial & CRM Inteligente** — identificação de oportunidades, qualificação de leads e preparação de abordagens comerciais personalizadas.
3. **Automação de Processos & Agentes Digitais** — estruturação de fluxos operacionais, atendimento inicial e organização documental.
4. **Consultoria de Presença Digital e Tráfego Pago** — estruturação de funis, públicos, copy de anúncios e criativos de conversão.

O próprio manual proíbe inferir clientes, contratos, resultados, certificações, parcerias, preços, prazos garantidos ou capacidade já contratada.

## 3. Limites operacionais que devem acompanhar as ofertas

- Pesquisa, planeamento, copy, roteiros, qualificação e preparação de propostas podem ser apresentados como trabalho assistido, sujeito à validação da ferramenta e da evidência usada.
- Geração multimédia automatizada no Worker não deve ser prometida: as rotas de imagem/vídeo/voz e os fornecedores sem quota gratuita confirmada permanecem bloqueados; Canva/Adobe são destinos de produção assistida, não prova de integração automática Worker.
- Prospecção não equivale a contacto externo. Mensagens, campanhas, publicação, agendamento externo, contratos, pagamentos e compromissos exigem autorização específica do Fundador.
- Tráfego pago pode ser analisado ou preparado em rascunho; não activar orçamento nem despesa. O objectivo financeiro registado é 0 USD e qualquer custo exige aprovação.
- CRM e workspace de clientes existem no modelo de dados, mas o snapshot consultado contém zero leads e zero workspaces. Não declarar carteira de clientes nem casos de sucesso.

## 4. Campos comerciais ainda não confirmados

| Campo | Estado | Regra de utilização |
|---|---|---|
| Nome/identidade operacional | Documentado no repositório e no manual do Fundador | Não equivale a prova de registo legal |
| Quatro áreas de serviço | Documentadas pelo Fundador | Requerem revisão e aprovação para uso como catálogo oficial activo |
| Preço por serviço | Não confirmado | Não cotar nem inventar; proposta deve indicar “sob avaliação” |
| Moeda e condições de pagamento | Não confirmadas | Não assumir USD/AOA, sinal, parcelamento ou método |
| SLA e prazos | Não confirmados | Não prometer prazo garantido |
| Capacidade/equipa contratada | Não confirmada | Não anunciar disponibilidade ou dimensão de equipa |
| Clientes, portfólio e resultados | Sem evidência no snapshot consultado | Não inventar testemunhos, marcas ou métricas |
| Cobertura geográfica e enquadramento legal | Não confirmados documentalmente | Não alegar licenças, registo ou presença internacional |
| Custos de terceiros | Variáveis e dependentes da conta/fornecedor | Bloquear qualquer despesa sem aprovação |

## 5. Processo comercial mínimo a implementar com dados reais

1. Lead: origem, consentimento, necessidade, serviço de interesse e responsável.
2. Qualificação: adequação, urgência, orçamento declarado pelo cliente e informação em falta.
3. Proposta: escopo, exclusões, entregáveis, dependências, preço validado, validade e condições.
4. Contrato: minuta revista e aprovação/assinatura humana; nunca presumir celebração.
5. Tarefa/entrega: responsável, critérios de aceitação, evidência, custos e estado.
6. Aceitação: confirmação do cliente registada, sem a inferir da conclusão técnica.
7. Financeiro: factura/recibo, valor, moeda, vencimento, recebimento e custos comprovados.

Nenhuma etapa deve avançar por mera resposta de IA. O percurso só é considerado concluído quando cada registo existe e está ligado ao anterior.

## 6. Recuperação autorizada — estado confirmado em produção

- O Fundador autorizou explicitamente a recuperação do Manual de Verdade Operacional.
- Foi criada a versão 2 com o mesmo conteúdo de origem, `status='draft'`, `reviewed_by=NULL` e `reviewed_at=NULL`.
- A versão 1 ficou preservada em `knowledge_item_versions`; a versão 2 também foi registada no histórico com nota de recuperação autorizada.
- A verificação posterior confirmou versão 2 em `draft`, zero perfis empresariais aprovados e zero memórias operacionais aprovadas.
- O conteúdo ainda não é injectado como conhecimento aprovado. A aprovação da versão 2 continua a exigir revisão explícita do Fundador. A aprovação não activa integrações, campanhas, pagamentos ou compromissos externos.

## 7. Critérios para fechar este P0

- [ ] Fundador valida ou corrige o nome/posicionamento e as quatro áreas de serviço.
- [ ] Cada serviço tem escopo incluído/excluído, entregáveis, dependências e critérios de aceitação.
- [ ] Preços, moeda, condições, SLA e política de revisão estão aprovados ou explicitamente marcados como “sob avaliação”.
- [ ] Evidência de capacidade e portfólio é anexada; ausência de evidência permanece declarada.
- [x] Nova versão 2 do manual criada como `draft` e histórico preservado na D1.
- [ ] Fundador revê e aprova explicitamente a versão 2 na D1.
- [ ] Contexto dos agentes é verificado após aprovação, sem incluir registos arquivados/rejeitados.

**Conclusão:** existe material de origem suficiente para preparar o catálogo, mas não existe ainda uma versão aprovada e activa da verdade comercial no snapshot consultado. Nenhum preço, SLA, cliente, resultado ou compromisso foi inventado neste documento.
