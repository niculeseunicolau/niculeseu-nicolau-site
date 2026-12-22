# Fase 10 — Horários individuais e controlo de execução dos agentes

## Objectivo
Executar trabalho automaticamente em horários próprios por agente, respeitando o horário de Luanda, uma pausa comum e um limite conservador de uma tarefa por ciclo do Cron.

## Horário da empresa
Fuso horário: `Africa/Luanda`.

- Janela geral: 07h00–23h00.
- Pausa comum: 12h00–14h30.
- Fora da janela e durante a pausa, o dispatcher não inicia novas tarefas.
- O Cron permanece a cada cinco minutos; cada ciclo executa no máximo uma tarefa.

## Horários individuais

| Agente | Janelas locais |
|---|---|
| SCOUT | 07h00–09h00 |
| RESEARCH | 07h00–12h00 |
| ANALYST | 09h00–12h00; 21h30–22h30 |
| MOTHER | 07h00–12h00; 14h30–23h00 |
| OPERATIONS | 09h00–12h00; 14h30–17h30 |
| ADMIN | 09h00–12h00; 21h30–23h00 |
| PRODUCER | 14h30–19h30 |
| CREATOR | 14h30–19h30 |
| MARKETING | 17h30–21h30 |
| SALES | 09h00–12h00; 17h30–21h30 |
| COMMUNITY | 17h30–22h30 |
| SUPPORT | 09h00–12h00; 17h30–22h30 |

## Regras de execução
- O dispatcher consulta até 50 tarefas elegíveis e escolhe a primeira cujo agente esteja dentro da sua janela.
- Mantém prioridades, dependências, limites de tentativas e a execução sequencial existente.
- Não cria tarefas, não chama modelos sem tarefa e não executa agentes fora do horário.
- Agentes sem janela específica usam a janela geral da empresa, excluindo a pausa.
- Recuperação de leases expiradas continua dentro da janela operacional; durante a pausa e fora do horário não são iniciadas tarefas nem executada manutenção do dispatcher.

## Limites conhecidos
- Os horários são definidos no código, não editáveis no painel.
- O Cron de cinco minutos limita a cadência; não significa execução contínua.
- Esta alteração não liga fornecedores, não altera credenciais, quotas, bindings ou D1.
- A disponibilidade de Gemini, Z.AI, OpenRouter, Workers AI e Tavily depende das credenciais, permissões, quotas, billing e políticas de dados efectivos; Groq foi retirado do runtime.
- A implementação em GitHub não equivale a deploy em produção. O deploy exige validação e verificação separadas.

## Validação
Os testes estáticos verificam a presença das doze escalas, a pausa, o filtro do dispatcher e o limite de execução sequencial. A validação funcional com dados reais e o deploy de produção devem ser registados separadamente.
