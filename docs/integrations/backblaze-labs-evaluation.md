# Backblaze Labs — avaliação de integração para a Pechoty

**Estado:** avaliação técnica concluída; nenhum novo fornecedor de IA, plano pago ou serviço externo foi activado.

## O que a Backblaze Labs disponibiliza

Backblaze Labs é um catálogo de projectos de código aberto e exemplos para construir sobre o Backblaze B2. Não é um único modelo de IA nem um fornecedor de inferência. Os projectos combinam armazenamento B2 com ferramentas e modelos de terceiros.

## Projectos com utilidade identificada

| Projecto | Utilidade | Adequação à Pechoty |
|---|---|---|
| [B2 TypeScript SDK](https://github.com/backblaze-labs/b2-sdk-typescript) | SDK oficial em TypeScript/JavaScript para a API nativa B2; sem dependências de runtime e baseado em APIs Web, streams e WebCrypto. | Candidato técnico para uma prova isolada no Cloudflare Workers. A documentação declara compatibilidade com runtimes Edge, mas o projecto está no Backblaze Labs; não substituir o adaptador actual antes de testes reais de upload, leitura, multipart e eliminação. |
| [B2 MCP Server](https://github.com/backblaze-labs/b2-mcp) | Servidor MCP com ferramentas de gestão e dados B2, incluindo buckets, chaves, Object Lock, uploads, downloads, listagem e relatórios. | Útil para um futuro operador de armazenamento com permissões limitadas. Não ligar directamente à IA Mãe: expõe operações administrativas e destrutivas; o servidor precisa de um runtime Node.js e de uma ligação MCP própria. |
| [Genblaze](https://github.com/backblaze-labs/genblaze) | SDK Python para orquestrar modelos de texto, imagem, vídeo, voz e música de vários fornecedores e guardar artefactos no B2. | Referência para pipelines multimédia e rastreabilidade, não um modelo de IA próprio. O runtime Python e os fornecedores externos não cabem directamente no Worker actual nem garantem execução gratuita. |
| [Exemplo Genblaze multimédia](https://github.com/backblaze-labs/genblaze-gen-media-multi-provider-sample) | Pipeline de storyboard, imagem, vídeo, voz, música e composição MP4. | Não adoptar como dependência de produção: o exemplo precisa de fornecedores externos e de ferramentas como FFmpeg, algumas com cobrança ou limites variáveis. |
| [Catálogo Backblaze Labs](https://github.com/backblaze-labs) | Catálogo de ferramentas, skills e exemplos. | Fonte para avaliação selectiva; não instalar os 173 projectos no repositório. |

## Arquitectura recomendada

1. **Manter o B2 como armazenamento de ficheiros**, sem lhe atribuir capacidades de geração de IA. O B2 guarda e entrega objectos; os modelos externos analisam ou geram conteúdo.
2. **Manter o adaptador S3 actual durante a correcção das permissões.** O código já implementa upload simples, multipart, leitura, verificação e remoção; os testes cobrem estas operações. A migração para o SDK oficial só deve avançar depois de uma comparação em ambiente de teste, sem tocar nos objectos actuais.
3. **Não entregar chaves B2 aos modelos.** A IA deve chamar ferramentas internas com permissões mínimas. Leitura e preparação podem ser delegadas; eliminação, gestão de chaves, buckets e retenção exigem autorização do Fundador.
4. **Gerar um manifesto por produção multimédia**, guardando no B2 os ficheiros e na D1 os metadados, versões, fornecedor/modelo usado, origem, licença, hash, estado de revisão e aprovação. Isso permite rastrear cada ficheiro sem colocar credenciais ou conteúdo privado no contexto do modelo.
5. **Só activar novos modelos quando a utilização gratuita estiver confirmada.** O nome de um projecto Backblaze Labs não representa uma quota de IA gratuita.

## Limites actualmente verificados na Pechoty

- O B2 está configurado no Worker como armazenamento alternativo, mas o teste real de escrita/leitura/remoção exige sessão autenticada do Fundador. A sessão actualmente aberta devolveu HTTP 401 no MFA; por isso não há prova recente de que a chave tem permissões de leitura, escrita e remoção.
- O inventário D1 contém ficheiros armazenados e dois registos com falha. Não foram eliminados nem reescritos durante esta auditoria.
- A análise de imagens/vídeos/documentos usa o fornecedor de visão configurado. A transcrição de áudio e a geração de imagens continuam desactivadas porque não existe uma integração gratuita e operacionalmente comprovada para essas funções.
- Os exemplos Genblaze consultados dependem de fornecedores de IA externos e não constituem uma alternativa gratuita automática.

## Decisão técnica

**Não adicionar agora o B2 MCP ou Genblaze ao Worker de produção.** Primeiro corrigir a elegibilidade e diagnóstico das permissões B2; depois testar o SDK TypeScript oficial numa branch isolada e comparar os resultados com o adaptador actual. A IA Mãe recebe apenas operações de ficheiro autorizadas, nunca controlo administrativo total do B2.
