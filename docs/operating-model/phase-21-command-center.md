# Fase 21 — Centro de Comando e clareza operacional

## Objectivo

Tornar a primeira página do escritório o ponto de entrada para a operação: mostrar o que existe, o que exige decisão e para onde o Fundador deve seguir, sem obrigar a navegar por separadores para descobrir pendências.

## Contrato de dados

A rota autenticada `GET /api/admin/command-center` devolve indicadores agregados da D1 e da configuração do Worker:

- estado do roster fixo de 12 agentes;
- tarefas pendentes, em execução, falhadas, em revisão humana, sem agente e bloqueadas/à espera de dependências;
- aprovações pendentes;
- módulos de formação em rascunho e avaliações falhadas;
- estado de preparação da biblioteca multimédia e binding R2;
- elegibilidade de configuração do fornecedor Z.AI;
- migrações conhecidas ainda não registadas no ledger de produção.

Não devolve segredos, conteúdo de tarefas, mensagens de clientes ou payloads de aprovações. Não chama modelos nem fornecedores externos. Os valores são agregados no servidor.

## Prioridades e encaminhamento

A UI gera cartões a partir dos valores devolvidos. As prioridades incluem aprovação humana, verificação de entregas, tarefas falhadas, dependências bloqueadas, recuperação/backup, biblioteca multimédia, integração Z.AI, formação e atribuição de tarefas.

Cada cartão abre a secção existente adequada. O Centro de Comando não executa tarefas, não reabre falhas, não aprova conteúdo e não envia mensagens. Para aprovações, desloca o foco para a fila existente do Fundador.

## Segurança

- Usa a sessão administrativa e os mesmos controlos de acesso existentes.
- Consulta apenas dados agregados; não lê nem apresenta credenciais.
- Não efectua chamadas de IA ou de API externa.
- A presença de `ZAI_API_KEY` e a elegibilidade por configuração não são apresentadas como prova de teste bem-sucedido; o estado de teste provém dos eventos de integração existentes.
- As migrações são apenas apresentadas como pendentes. Não são aplicadas por esta fase.
- O bloqueio multimédia mantém-se até existir migration 0026 e armazenamento privado configurado.
- Nenhuma decisão externa ou publicação é automatizada.

## Aceitação

1. A rota funciona com as tabelas existentes em produção até à migration 0021.
2. O endpoint não exige as tabelas das migrations 0022–0027.
3. Ausência da migration 0026 é representada como biblioteca não pronta, sem erro de consulta.
4. A UI não cria cartões para contagens nulas ou zero.
5. Cartões encaminham para secções existentes e preservam os seus IDs.
6. O roster mantém exactamente 12 agentes.
7. Nenhuma chave, texto privado ou payload sensível é devolvido.
8. CI valida o endpoint, a navegação e a ausência de fornecedores Qwen/Ollama no runtime.
