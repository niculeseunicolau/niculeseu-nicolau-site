# Fase 19 — Organização da interface e navegação por áreas

## Objectivo
Reduzir a carga cognitiva da administração sem remover módulos, identificadores de página, endpoints, registos, permissões ou histórico.

## Navegação consolidada
- **Comando:** visão geral, conversa com a IA Mãe e canais da Nave-Mãe.
- **Equipa:** os 12 agentes, salas de trabalho e formação/avaliação.
- **Trabalho:** fila de tarefas e entregáveis/documentos.
- **Conhecimento:** memória e base empresarial aprovada.
- **Comercial:** CRM/oportunidades e atendimento/marcações.
- **Estúdio de conteúdo:** biblioteca multimédia, campanhas editoriais e publicação social.
- **Sistema:** integrações e segurança/acessos.

## Decisões de implementação
- As 16 páginas existentes continuam preservadas, cada uma aparece uma única vez na navegação agrupada.
- Os agrupamentos são recolhíveis e navegáveis por teclado; a disposição adapta-se ao ecrã móvel.
- Não foram apagados dados, tabelas, páginas, APIs, permissões nem funcionalidades.
- Os nomes no topo passam a indicar a área e o contexto da página.
- A distribuição de objectivos pela IA Mãe fica como entrada operacional principal; atribuição manual e criação de fluxos personalizados ficam recolhidas em ferramentas avançadas, sem apagar os formulários nem os endpoints.
- A consolidação é de navegação e linguagem; as operações especializadas continuam separadas até à conclusão dos testes de equivalência funcional. Isto evita fundir formulários e endpoints diferentes prematuramente.

## Critérios de aceitação
1. Cada identificador de página original aparece exactamente uma vez na navegação.
2. Todas as 16 áreas existentes permanecem acessíveis.
3. A navegação por `data-page` e os carregadores de cada página continuam intactos.
4. Os grupos recolhíveis funcionam em desktop e móvel.
5. A validação automática não detecta remoção ou duplicação de página.

## Próxima sequência
Após esta fase, mapear equivalência funcional entre conversa/canais da Nave-Mãe, tarefas/documentos, CRM/atendimento e biblioteca/campanhas/publicação. Unificar apenas quando forem preservados contratos de API, permissões, estado e histórico.
