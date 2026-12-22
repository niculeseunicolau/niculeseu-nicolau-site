# P0 — Auditoria de identidade PCA e autorização

Data: 2026-12-22
Âmbito: revisão local do código e testes; nenhuma mutação em D1 de produção, alteração de secrets, publicação ou deploy.

## Evidência de código

- O login por conta exige utilizador activo, palavra-passe válida, MFA activado e TOTP ou código de recuperação válido.
- A sessão criada é associada a `admin_users` através de `admin_session_identities`; a leitura da sessão exige identidade activa, MFA activado, MFA verificado, papel da sessão igual ao papel actual da conta e papel numa allowlist (`founder`, `operator`, `auditor`).
- Sessões legadas sem identidade/MFA falham fechadas. O login legado do Founder por token está configurado como desactivado (`FOUNDER_LEGACY_LOGIN_ENABLED=false` no código/configuração verificada anteriormente).
- O router administrativo exige uma permissão mapeada para cada combinação método/rota; rotas e métodos não registados são recusados. A tabela de permissões separa Founder, Operator e Auditor; aprovações, segurança de escrita, social dispatch, media e outras acções sensíveis são concedidas ao Founder por omissão.
- O `FOUNDER_ADVISOR` é bloqueado para papéis diferentes de Founder em operações identificadas no router.

## Correcções locais

- Logout deixa de registar todos os utilizadores como Founder. A auditoria passa a usar a identidade/papel da sessão validada e classifica tokens inválidos/expirados como negados.
- Criação manual de tarefas deixa de gravar sempre `created_by='founder'`; grava o papel autenticado da sessão, preservando a distinção entre Founder e Operator.
- Foram adicionados testes de regressão para ambas as correcções.

## Validação

- `node --test tests/*.runtime.test.mjs`: 264/264 aprovados.
- `python3 -m unittest discover -s tests -p 'test_*.py' -q`: 331/331 aprovados.
- `node --check worker/index.js`: aprovado.
- `git diff --check`: aprovado.

## Limites e pendências

- A revisão confirma a lógica no código e nos testes, não confirma a identidade PCA em D1 de produção nem a sessão real do Fundador. A verificação do registo real requer uma consulta remota estritamente read-only e não foi executada neste checkpoint.
- Não foi realizado teste E2E com contas Founder/Operator/Auditor reais, MFA real e cookies reais.
- Não se deve declarar a segurança PCA certificada até validar o registo activo do Founder, MFA, papel, revogação e respostas 401/403 em produção, sem expor dados pessoais.
- Nenhum deploy foi efectuado; estas correcções permanecem locais nesta branch.
