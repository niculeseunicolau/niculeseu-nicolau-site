# Fase 47 — Notion: pesquisa e pré-visualização read-only

**Estado do código local:** implementado e coberto por testes focados.  
**Estado externo:** não certificado; não foi feita chamada real ao workspace nesta execução.  
**Permissão:** Founder-only para teste de credencial, pesquisa e leitura de páginas.  
**Escrita Notion:** permanentemente desactivada neste adaptador.

## Contrato implementado

- `GET /api/admin/integrations/notion/search?q=...` pesquisa páginas partilhadas com a integração.
- `GET /api/admin/integrations/notion/pages/{page_id}` lê o título, URL, data de edição e blocos da página.
- A pesquisa devolve apenas objectos `page`; bases de dados e outros objectos não são apresentados como páginas.
- A leitura percorre paginação e blocos aninhados até profundidade 2.
- Limites por leitura: 200 blocos, 12 pedidos HTTP e 100.000 caracteres. O resultado inclui contadores e `truncated` quando o limite é atingido.
- IDs são validados antes da chamada externa; URLs de páginas só são devolvidos se forem HTTPS; cada resposta é limitada e o conteúdo remoto é escapado antes de ser inserido na UI.
- O painel permite pré-visualizar e abrir a página original no Notion.
- Todas as operações HTTP deste adaptador são GET, excepto a pesquisa da API Notion que usa POST por contrato oficial. Esse POST é apenas de pesquisa e não altera dados.
- `writes_enabled=false` em todos os resultados. Não existem endpoints para criar, editar, arquivar ou eliminar páginas.

## Segurança e privacidade

A pesquisa e a leitura ficam limitadas ao Fundador enquanto o workspace Notion não tiver uma separação comprovada entre informação pessoal e empresarial. Operadores e auditores não recebem conteúdo Notion. A autorização é aplicada no Worker, além da ocultação da secção na UI.

O teste de ligação chama apenas `/users/me`; comprova a autenticação e identidade da integração, não comprova que páginas específicas foram partilhadas, nem que pesquisa e leitura de conteúdo funcionam. Por isso o estado da integração distingue `identity_tested` de `search_tested` e `page_read_tested`, estes últimos permanecem falsos até haver evidência própria.

O conteúdo do Notion é tratado como dado não confiável. Não é convertido automaticamente em conhecimento aprovado, instruções de agentes ou tarefas. A importação para a Base de Conhecimento exigirá um fluxo separado, escolha explícita do âmbito (empresa/Fundador), revisão e aprovação.

## Critérios de aceitação

1. Secret `NOTION_API_KEY` configurado como Worker Secret, nunca no HTML ou Git.
2. O teste de identidade devolve o utilizador/bot da integração sem expor o token.
3. Apenas o Fundador consegue pesquisar e ler conteúdo Notion.
4. Página não partilhada ou inexistente não é apresentada como sucesso.
5. Paginação, profundidade, número de pedidos e tamanho total ficam limitados.
6. Conteúdo remoto é escapado; links externos abrem em separador separado.
7. Não existe qualquer método de escrita Notion.
8. Teste real de página partilhada passa antes de marcar pesquisa/leitura como validadas.

## Evidência local desta implementação

- Node: 6 testes de `tests/notion-readonly.runtime.test.mjs` aprovados.
- Python: 3 testes de `tests/test_phase47_notion_readonly.py` aprovados.
- Sintaxe de `worker/notion.js` e `worker/index.js` aprovada.
- Sintaxe JavaScript inline de `admin.html` aprovada.
- `git diff --check` aprovado.

Estes testes usam respostas simuladas. Não provam a presença do Secret, partilha de páginas, quotas do workspace ou disponibilidade externa. Nenhuma migração, alteração de Secret, escrita no Notion, chamada real, deploy ou publicação foi executada.
