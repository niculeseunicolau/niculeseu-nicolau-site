# Fase 21 — inteligência do Centro de Comando

## Objectivo
Dar ao Fundador uma leitura directa do estado da operação e das próximas acções, usando os indicadores que a API já devolve.

## Estado apresentado
- Agentes activos face ao quadro fixo de 12.
- Leads registados no CRM.
- Tarefas prontas, em execução, bloqueadas e à espera.
- Conversas abertas.
- Prioridades calculadas a partir desses contadores.

## Regras de recomendação
- Falhas são encaminhadas para revisão; não são repetidas automaticamente pelo painel.
- Tarefas bloqueadas ou à espera são encaminhadas para a fila, sem alterar dependências.
- Tarefas prontas são encaminhadas para revisão, não executadas por um botão novo.
- Conversas abertas encaminham para Atendimento; o painel não responde ao cliente.
- CRM sem leads apresenta a necessidade de iniciar captação, não cria contactos fictícios.
- O número de agentes é comparado com a estrutura fixa de 12.

## Plano opcional da IA Mãe
- É pedido apenas quando o Fundador carrega no botão.
- Usa o snapshot actual de contagens e o canal `standard`.
- A rota existente aceita uma selecção explícita de fornecedor; este botão solicita `zai` com fallback desactivado e só apresenta a resposta se o fornecedor reportado for `zai`. A execução directa por Z.AI é exclusiva do Fundador.
- A resposta é apresentada como texto, com fornecedor, modelo e canal indicados.
- O pedido não executa tarefas, não publica conteúdos, não envia mensagens nem assume compromissos.

## Preservação e segurança
- Não foram criados novos endpoints nem alterados contratos de API.
- O painel usa apenas `GET /api/admin/overview` para indicadores e o endpoint existente `POST /api/admin/ai/chat` mediante acção explícita.
- Não apresenta análise como execução concluída.
- Falha de consulta remove a recomendação baseada em dados antigos e mostra indisponibilidade.

## Critérios de aceitação
1. Os cartões são preenchidos a partir da resposta actual do endpoint de overview.
2. Cada recomendação abre a secção existente correspondente.
3. A análise generativa não é executada ao abrir a página.
4. O canal é `standard` e a resposta só é apresentada para `zai`.
5. O texto gerado não é injectado como HTML.
6. O pedido não tem efeitos externos.