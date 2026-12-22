# Pechoty — Agentes especializados e fluxos

Mantêm-se os 12 agentes e os respectivos IDs. A especialização altera funções, competências, instruções, mapeamentos e currículos sem duplicar agentes nem eliminar histórico.

| Agente | Responsabilidade |
|---|---|
| MOTHER | Orquestração, prioridades, tarefas, dependências e supervisão |
| SCOUT | Pesquisa externa, tendências, concorrência e fontes verificáveis |
| RESEARCH | Síntese, ideação automática, pontuação de oportunidades, briefs e prompts para CREATOR |
| CREATOR | Copywriter, editor, roteiros, textos e prompts criativos |
| ANALYST | Finanças, tesouraria, custos, margens, orçamento e previsões |
| OPERATIONS | Jurídico/Legal Operations, fontes angolanas, conformidade e minutas |
| SALES | Negociação, objecções, relações com clientes e respostas comerciais |
| COMMUNITY | Escuta e gestão de redes, moderação e rascunhos de resposta |
| SUPPORT | Triagem e resolução de pedidos de clientes |
| MARKETING | Posicionamento, campanhas, distribuição e KPI |
| PRODUCER | Produção audiovisual e controlo editorial/técnico |
| ADMIN | Documentos, administração, permissões e auditoria |

## Pipelines
- **Ideia → Copywriter:** SCOUT pesquisa; RESEARCH gera e pontua ideias e cria prompts; CREATOR escreve; ANALYST revê.
- **Análise Jurídica:** SCOUT reúne fontes angolanas; OPERATIONS analisa normas e riscos; ADMIN organiza dossier para revisão profissional.
- **Análise Financeira:** ANALYST reconcilia valores, caixa, margens, ponto de equilíbrio e cenários; OPERATIONS lista controlos; ADMIN compila.
- **Atendimento e Negociação:** SUPPORT faz triagem; SALES prepara estratégia e respostas; COMMUNITY adapta os rascunhos ao canal.

Os fluxos reutilizam a fila durável, dependências, idempotência e revisão do Fundador. Nenhum fluxo autoriza envio, publicação, pagamentos, assinatura ou contratação.

## Formação e custos
Os 12 currículos existentes mantêm-se em estado draft até avaliação e aprovação; histórico preservado. Pesquisa jurídica e externa requer fontes reais. O painel diferencia credencial, plano gratuito e quota por modelo/canal. Groq foi retirado do runtime e do fallback. A execução dos currículos depende dos fornecedores actualmente permitidos (Gemini, Z.AI e OpenRouter), cada um sujeito a confirmação de quota, billing/overage e política de dados; Workers AI permanece bloqueado. Fallback pago permanece desligado.

## Backblaze B2
`B2_S3_HEAD_OBJECT_FAILED:403` é uma recusa de acesso e, por si só, não prova que falte `readFiles`: a causa pode ser suspensão/restrição da conta ou escopo/permissões da chave. Confirmar primeiro o estado da conta na consola B2; só depois validar `readFiles`/`writeFiles` no bucket `pechoty2`. O Worker preserva uploads `pending_upload` para retoma; validar upload, leitura/integridade e exclusão controlada após reactivação.

Migrações, tabelas e dados históricos (incluindo referências de providers antigos) não são apagados; remover resíduos só após confirmar que não existem dependências.

## Provedores sociais descontinuados
Buffer e Zernio, que estavam apenas como integrações opcionais não configuradas, passam ao estado `disabled` (descontinuados no fluxo activo). As linhas permanecem na D1 para auditoria e histórico, mas deixam de aparecer na lista operacional. Metricool (handoff MCP/ChatGPT) e `native_platforms` (encaminhamento manual para estúdios oficiais) permanecem activos como modos de encaminhamento aprovados.
