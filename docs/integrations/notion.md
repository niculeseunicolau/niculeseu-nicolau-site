# Notion — integração protegida

## Estado e âmbito

A integração é implementada no Worker e funciona em modo **somente leitura**. Usa a API oficial do Notion com a versão `2022-06-28`.

Capacidades expostas:
- validar a identidade da integração através de `GET /v1/users/me`;
- pesquisar até 10 páginas que tenham sido explicitamente partilhadas com a integração através de `POST /v1/search`;
- devolver apenas ID, título, URL e data da última edição.

Não existem rotas para criar, editar, arquivar, eliminar ou partilhar páginas. O conteúdo integral das páginas e blocos não é devolvido.

## Configuração

1. Criar uma integração interna em Notion → Settings → Connections → Develop or manage integrations.
2. Conceder apenas a capacidade de leitura necessária.
3. Partilhar individualmente com essa integração as páginas ou bases de dados que a Pechoty deve pesquisar.
4. Guardar o token no Worker como Secret:
   `NOTION_API_KEY`.
5. Não guardar o token em `wrangler.toml`, HTML, JavaScript público, D1 ou GitHub.
6. Fazer deploy e executar **Testar ligação** no painel de Integrações.
7. Usar Pesquisa no Notion. Se uma página não tiver sido partilhada com a integração, não aparecerá nos resultados.

## Endpoints autenticados

- `POST /api/admin/integrations/notion/test` — valida credenciais e identidade.
- `GET /api/admin/integrations/notion/search?q=termo` — pesquisa páginas autorizadas.

Ambos exigem sessão administrativa e permissões `integrations.test` ou `integrations.read`. O token nunca é devolvido ao cliente. Erros devolvidos são limitados e não incluem headers de autenticação.

## Limites e validação

- Pesquisa limitada a 10 resultados por pedido e a 100 caracteres de consulta.
- Timeout de 10 segundos.
- A pesquisa usa o âmbito que a integração recebeu no Notion; não contorna as permissões da workspace.
- O estado só pode ser apresentado como operacional depois de o teste autenticado responder com sucesso.
- Escritas e sincronização bidireccional permanecem desactivadas até existir uma política de aprovação, mapeamento de dados e auditoria específica.
