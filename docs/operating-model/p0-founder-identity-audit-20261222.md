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

## Verificação remota read-only da D1 de produção

Consulta executada em 2026-12-22 directamente na D1 `niculeseu-company-crm`, com `SELECT` apenas; metadados do fornecedor confirmaram `rows_written=0` e `changed_db=false`.

- Existe exactamente uma conta `founder`, com `status='active'` e `mfa_enabled=1`.
- Existem 12 registos em `admin_session_identities`; todos os registos agregados consultados correspondem a `founder`, conta activa, MFA activado e `mfa_verified=1`.
- Dos 12 registos de sessão ligados, 11 satisfazem simultaneamente validade temporal, actividade nos últimos sete dias, ausência de revogação e correspondência do papel Founder com a conta. Um registo não satisfaz todos os critérios actuais.
- Não foram devolvidos emails, hashes, tokens, IDs de utilizadores ou segredos.

## Limites e pendências

- O registo PCA está confirmado na D1 de produção e o servidor tem sessões Founder ligadas a identidade/MFA verificadas. Isto não permite identificar qual cookie está actualmente no browser do utilizador nem provar o E2E do login nesta sessão.
- Não foi realizado teste E2E com contas Founder/Operator/Auditor reais, MFA real e cookies reais; o snapshot e a D1 consultada não mostram contas Operator/Auditor activas.
- A segurança PCA não está certificada integralmente até executar testes E2E de login, revogação e respostas 401/403 por papel, sem expor dados pessoais.
- Nenhum deploy foi efectuado; as correcções de auditoria permanecem locais nesta branch.
