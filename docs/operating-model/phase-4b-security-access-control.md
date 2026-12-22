# Fase 4B — Segurança, permissões e controlo operacional

**Estado:** integrada em `main`, migração `0005` aplicada e verificada em produção, Worker e Pages publicados em 12 de Dezembro de 2026.  
**Base:** `main` após a Fase 4A; migração `0004_safe_baseline_agent_reconciliation` aplicada e verificada em produção.  
**Princípio:** menor privilégio, negação por omissão, rastreabilidade e aprovação humana específica.

## 1. Estado inicial confirmado

A API tinha uma única credencial administrativa e aplicava a mesma verificação de sessão a todas as rotas administrativas. Não existia uma matriz efectiva de permissões por acção. O endpoint público `/health` expunha contagens operacionais. O login não registava nem limitava tentativas falhadas. A tabela de aprovações guardava o payload, mas não uma impressão criptográfica nem uma validade associada à decisão. Os 12 agentes não tinham permissões de ferramentas explícitas.

## 2. Identidade e sessões

- A credencial `ADMIN_TOKEN` continua exclusivamente no Worker Secret. É utilizada como material de derivação da chave de cifragem MFA; o login legado apenas por token está desactivado por defeito (`FOUNDER_LEGACY_LOGIN_ENABLED=false`), e as contas Founder/operador exigem email, palavra-passe e MFA. A versão de produção só receberá este gate após validação e publicação autorizada.
- Cada sessão continua a usar token aleatório e apenas o hash SHA-256 é persistido.
- `admin_session_controls` associa a sessão a um papel e permite revogação sem alterar a tabela histórica `admin_sessions`.
- Sessões antigas são reconciliadas como `founder`, preservando o acesso existente.
- A sessão é válida apenas se existir em ambas as tabelas, não estiver expirada, não estiver revogada e não ultrapassar sete dias sem actividade.
- A validade absoluta mantém o limite actual de 14 dias.
- Logout revoga a sessão em vez de apagar o registo.
- O último acesso é actualizado no máximo uma vez em cada 15 minutos para limitar escritas desnecessárias.

Não há criação de utilizadores nem emissão de sessões para `operator` ou `auditor` nesta fase. Esses papéis ficam definidos na matriz, mas não podem ser atribuídos até existir identidade individual e um fluxo de provisionamento aprovado.

## 3. Autorização por papel e acção

A tabela `role_permissions` contém permissões explícitas. Cada rota administrativa tem uma permissão própria; rota não mapeada é recusada. O papel `founder` recebe todas as permissões da lista. `operator` recebe apenas capacidades operacionais limitadas. `auditor` recebe leitura.

A autorização é validada no Worker em cada pedido, nunca no frontend. A interface apenas apresenta a informação; não é uma fronteira de segurança. O Fundador pode activar/desactivar permissões dos papéis Operador e Auditor no painel; o papel Fundador permanece protegido. Como ainda não existe gestão de contas individuais, esses papéis não podem ser atribuídos a pessoas nesta fase.

## 4. Agentes e ferramentas

- `agent_tool_permissions` regista concessões por agente e ferramenta, com escopo e estado.
- Não são criadas concessões nesta migração.
- Ausência de registo significa negar.
- Nenhum agente pode executar publicação, contacto externo, pagamentos, contratos ou alterações de credenciais.
- O executor actual só chama modelos e guarda resultados internos; ainda não existe um gateway de ferramentas externas. Por isso, a Fase 4B não simula ferramentas nem concede permissões sem um executor real.

A activação de ferramentas requer a Fase 5: catálogo de ferramentas, contratos, validação de argumentos, permissões por tarefa, sandbox/limites, auditoria e testes próprios.

## 5. Protecção do login e pedidos

- Máximo de cinco tentativas falhadas por IP em 15 minutos.
- A tabela guarda apenas o hash do IP observado por Cloudflare, nunca o endereço em claro.
- Registos antigos de tentativas são limpos durante o fluxo de login; eventos de segurança têm retenção operacional de 180 dias.
- O formulário público limita a cinco pedidos por IP e três por email em 10 minutos, guardando apenas hashes de IP/email durante até 24 horas.
- Pedidos de escrita exigem origem exacta do site e JSON.
- Corpo máximo global de 64 KiB; formulário público mantém o limite mais restrito de 12 KiB.
- Cookie continua `HttpOnly`, `Secure` e `SameSite=Lax`.
- Respostas API incluem cabeçalhos de segurança e `Cache-Control: no-store`.
- `/health` passa a revelar apenas disponibilidade, sem contagens, nomes de tabelas ou indicadores internos.

O proxy Pages actual define a origem apenas quando o pedido chega sem cabeçalho Origin; pedidos cross-site com Origin diferente continuam bloqueados no Worker.

## 6. Aprovações com integridade

A tabela `approval_integrity` associa cada aprovação a:
- hash SHA-256 do tipo de acção, título e JSON exacto guardado;
- validade de 24 horas;
- referência à sessão que decidiu;
- campo de consumo reservado para o futuro executor.

Uma aprovação legada sem registo de integridade permanece visível, mas não pode ser aprovada pela nova API; deve ser submetida novamente. A decisão só é aceite se o hash ainda corresponder ao payload, a aprovação estiver pendente e não tiver expirado.

**Limite importante:** aprovar um pedido não executa a acção. Não existe ainda um executor de publicação, pagamento, contratos ou contacto externo. A Fase 4B não cria essa capacidade.

## 7. Auditoria

`security_audit_log` regista autenticação, revogação, recusas de autorização, pedidos/decisões de aprovação e alterações de permissões. Não deve conter tokens, palavras-passe, chaves, conteúdo integral de mensagens ou endereços IP em claro.

Os eventos operacionais existentes mantêm-se. O novo registo de segurança é separado para permitir consultas e retenção específicas.

## 8. Migração 0005

Ficheiro: `migrations/0005_security_access_control.sql`.

- Apenas cria tabelas e índices novos.
- Não altera nem apaga tabelas históricas.
- Não altera os 12 agentes.
- Não altera tarefas, execuções, leads, mensagens, conhecimento ou aprovações existentes.
- Reconcilia sessões existentes como `founder`.
- Não concede ferramentas a agentes.
- Regista a migração apenas se o marcador 0004 e os 12 mapeamentos existirem.

Activação concluída em 12 de Dezembro de 2026: exportação D1 concluída antes da alteração; SQL exacto testado numa cópia isolada; 23 instruções aplicadas em produção sem erros; marcador `0005_security_access_control` e sete tabelas novas confirmados; contagens históricas e 12 agentes preservados. O Worker foi publicado com sucesso (versão `a70dc8f7-d589-40e7-af3a-a64168a92b54`, 100% do tráfego) e o Pages de produção concluiu build/deploy no commit `29dcca27cc2985661abc81dd10473ae06fa61d7b`.

## 9. Testes de aceitação

1. Sem sessão: todas as rotas administrativas devolvem 401.
2. Sessão revogada, expirada ou inactiva por mais de sete dias: 401.
3. Papel sem permissão: 403 e evento de auditoria.
4. Rota administrativa não mapeada: 403.
5. Seis tentativas falhadas na mesma janela/IP: a sexta é limitada por 429.
6. Login correcto cria sessão com papel founder e hash, nunca guarda a credencial.
7. Logout revoga a sessão; reutilização do cookie falha.
8. `/health` não revela métricas internas.
9. Origem diferente e corpo excessivo são recusados.
10. Aprovação sem hash, expirada ou com payload alterado não pode ser aprovada.
11. Ferramentas dos agentes permanecem sem concessões.
12. Os 12 IDs/códigos/estados dos agentes e todos os registos históricos permanecem iguais.
13. Build principal do Worker conclui com sucesso antes de qualquer deploy.
14. Não são criados serviços pagos nem alterados secrets.

## 10. Limites que permanecem fora da Fase 4B

- Identidades individuais para equipa e atribuição de papéis operator/auditor.
- MFA/passkeys e recuperação de credenciais.
- Gateway de ferramentas executáveis para agentes.
- Revisão independente automatizada e motor de aprovação ligado a efeitos externos.
- Integração com SIEM/alertas externos.
- Testes de penetração externos.

Estes pontos exigem componentes e decisões adicionais; não devem ser declarados implementados por existir apenas uma tabela ou documentação.
