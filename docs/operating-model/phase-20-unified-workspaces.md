# Fase 20 — espaços de trabalho unificados

## Objectivo
Passar de uma lista de subpáginas visíveis em simultâneo para uma navegação principal curta e separadores contextuais. As páginas existentes continuam a usar os mesmos IDs, carregadores, contratos e endpoints.

## Espaços principais
- **Comando:** Visão geral, conversa com a IA Mãe e canais da Nave-Mãe.
- **Equipa e agentes:** equipa fixa de 12 agentes, salas e formação.
- **Trabalho e entregáveis:** fila de tarefas e documentos produzidos.
- **Conhecimento:** memória empresarial.
- **Comercial:** CRM/oportunidades e atendimento/marcações.
- **Estúdio de conteúdo:** biblioteca multimédia, campanhas editoriais e publicação social.
- **Sistema e segurança:** integrações e controlo de acesso.

## Implementação
- A barra lateral apresenta sete áreas de trabalho.
- Um segundo nível contextual apresenta apenas as páginas do espaço activo.
- Os separadores alternam as secções existentes; não duplicam os seus formulários ou estado.
- A Biblioteca multimédia mantém a regra de visibilidade exclusiva do Fundador.
- A navegação mantém suporte de teclado, mobile e `aria-current`.
- A criação manual de tarefas e pipelines permanece em Ferramentas avançadas; a distribuição de objectivos pela IA Mãe continua como entrada principal.
- Foram removidos os estilos específicos da navegação recolhível anterior, que deixou de ser usada.

## Preservação
- As 16 secções originais permanecem com os mesmos IDs.
- Não há migração D1, eliminação de tabelas, apagamento de dados nem alteração de permissões.
- Os fluxos de API e os carregadores de cada página permanecem separados até existir prova de equivalência funcional.

## Critérios de aceitação
1. Sete áreas principais únicas.
2. As 16 páginas aparecem uma vez no mapa contextual e permanecem uma vez no DOM.
3. O separador activo acompanha a página seleccionada.
4. Operadores e auditores não recebem o separador da Biblioteca multimédia.
5. Desktop, mobile e navegação por teclado funcionam.
6. Testes automatizados confirmam preservação de formulários e secções.

## Próxima fase
Unificar o centro de comando da IA Mãe com a visão de trabalho pendente, recomendação de próximas acções e estado real dos agentes, para que a interface indique o que já existe, o que está em curso e o que precisa de decisão do Fundador.