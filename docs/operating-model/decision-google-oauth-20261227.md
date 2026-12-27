# Decisão de arquitectura — Google OAuth

Data: 27 de Dezembro de 2026
Projecto: Pechoty Entertainment AI Office

## Decisão

**Google OAuth/OIDC não é requisito da arquitectura actual.** A autenticação própria existente utiliza email/palavra-passe, MFA TOTP obrigatório, códigos de recuperação de utilização única e sessões protegidas. A aplicação não deve depender de uma conta Google para permitir o acesso do fundador ou dos utilizadores.

## Evidência

- A revisão do código não encontrou fluxo Google OAuth/OIDC, callback OAuth, validação de state/nonce, troca de tokens ou configuração de Client ID.
- O fluxo local implementado cobre autenticação por credenciais, MFA, recuperação e autorização por sessão.
- Referências a Gmail ou a fornecedores de email não constituem autenticação Google.

## Consequências

- Não criar projecto OAuth nem credenciais Google para a autenticação da plataforma.
- Não remover código: não foi identificado código Google OAuth excedentário no runtime.
- Uma futura opção “Entrar com Google” exige decisão separada, desenho de OIDC, credenciais, consentimento, mapeamento de identidade e testes de segurança.

Esta decisão não certifica a segurança da autenticação em produção nem substitui testes reais de login e recuperação.
