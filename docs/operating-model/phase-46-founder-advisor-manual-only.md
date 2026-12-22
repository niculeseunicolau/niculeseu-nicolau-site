# Fase 46 — FOUNDER_ADVISOR manual-only e separação de dados

**Estado local:** implementação e testes focados concluídos.  
**Estado de produção:** migration 0046 não aplicada; deploy não realizado.

## Objectivo

Preservar exactamente 12 agentes empresariais e um assistente pessoal do Fundador, sem partilha automática de dados pessoais com a operação da Pechoty.

## Controlos

- O FOUNDER_ADVISOR só consulta knowledge_items e operational_memory aprovados com access_level=restricted e department=Fundador.
- O agente pessoal não integra o roster de orquestração empresarial da IA Mãe.
- A atribuição, configuração, treino e execução manual de tarefas pessoais exigem sessão Founder.
- Tarefas, documentos, eventos, métricas, currículos, aprovações, permissões, mensagens e schedules pessoais são filtrados das vistas dos operadores.
- O scheduler geral não executa FOUNDER_ADVISOR. A abertura diária é manual e Founder-triggered.
- O briefing pessoal e a tarefa empresarial de CREATOR são independentes; não existe parentTaskId nem leitura automática do resultado pessoal pela equipa empresarial.
- O endpoint de aprovação de planos empresariais rejeita FOUNDER_ADVISOR; tarefas pessoais são criadas directamente pelo Fundador.

## Migração

0046_founder_advisor_manual_only.sql desactiva apenas a linha de schedule daily_founder_briefing. Não elimina tarefas, eventos, resultados, documentos nem histórico.

## Critérios de aceitação

- [x] Contexto pessoal restrito.
- [x] Founder-only para atribuição, execução, treino e configuração.
- [x] Roster de orquestração empresarial sem FOUNDER_ADVISOR.
- [x] Filtragem de dados pessoais das vistas de operadores.
- [x] Briefing diário manual-only.
- [x] Plano empresarial de CREATOR independente do resultado pessoal.
- [x] Migration 0046 testada em SQLite.
- [ ] Migration aplicada em produção após backup e aprovação específica.
- [ ] Teste autenticado com um Founder e um operador em preview.
