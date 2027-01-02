# Claude Nexus 0.5.0

Assistente de mesa para Windows 10 e 11: um rosto de titânio em 3D, com energia vermelha, que vive na sua tela, atende por “Parceiro”, conversa pelo Claude, abre programas, pesquisa, organiza pastas e se atualiza sozinho.

É um projeto pessoal e independente. Não é um produto da Anthropic.

![Estados do avatar](docs/img/avatar-estados.png)

## Instalar

1. Confira o instalador. O resultado precisa ser igual ao conteúdo de `ClaudeNexus-Setup-0.5.0.exe.sha256`:

   ```powershell
   Get-FileHash .\ClaudeNexus-Setup-0.5.0.exe -Algorithm SHA256
   ```

2. Abra o `ClaudeNexus-Setup-0.5.0.exe`. Ele instala só para o seu usuário e não pede administrador.
   O instalador **não tem assinatura digital**, porque isso exige um certificado pago. O Windows deve mostrar "O Windows protegeu o computador". Se o SHA-256 conferiu, use *Mais informações* e *Executar assim mesmo*.
3. Para conversar com o Claude, instale o Claude Code oficial, se ainda não tiver:

   ```powershell
   winget install --id Anthropic.ClaudeCode --exact --source winget
   ```

4. No painel do Nexus, use *Entrar no Claude*. O login acontece no próprio Claude Code; o Nexus não vê a senha.

5. No primeiro uso, *Ativar tudo* liga de uma vez a voz, os avisos, o início com o Windows e as atualizações.

Sem o Claude Code, o avatar, as tarefas locais e o atalho para o site do Claude continuam funcionando.

## Usar

| Para | Faça |
|---|---|
| Abrir o painel | Clique no avatar ou no ícone perto do relógio |
| Mover ou redimensionar | Arraste o rosto; use a roda do mouse sobre ele |
| Chamar | Diga “Parceiro” e o pedido: “Parceiro, abre a calculadora”. Depois da resposta, continue falando por alguns segundos sem repetir o chamado |
| Conversar | Escreva ou fale. Se o assunto já apareceu em outra conversa, ele continua por lá |
| Pedir uma ação | Escreva ou fale: “abre o Chrome”, “minimiza tudo do Word”, “abaixa o volume”, “renomeia a planilha de clientes”, “preenche esse formulário”. O que não tem comando pronto ele faz olhando a tela e usando o mouse |
| Interromper | **Ctrl+Alt+Espaço**, enquanto ele usa o mouse e o teclado |
| Voltar ao Claude | “abre o Claude” ou “abre o Claude Code”: volta para a aba já aberta e só cria outra se não achar |
| Falar | Segure *Segure para falar*. Na primeira vez, baixe o módulo de voz em Ajustes (208 MB) |
| Mandar ordens do celular | Aba Celular, *Ativar ordens do celular*. Leia [docs/celular.md](docs/celular.md) |
| Vigiar o computador | “fica de olho no computador”, ou aba Celular, *Ficar de guarda agora*. Só uma ordem sua pelo celular libera |
| Iniciar com o Windows | Ajustes, *Iniciar junto com o Windows* (ligado por *Ativar tudo*) |

## Pausar, sair e desinstalar

- **Pausar:** botão *Pausar* no painel ou no menu do ícone perto do relógio. Pausado, o Nexus recusa qualquer tarefa. Ele também pausa sozinho quando você bloqueia o Windows.
- **Sair:** botão direito no avatar ou no ícone, *Sair*.
- **Desinstalar:** Configurações do Windows, Aplicativos, Claude Nexus. A inicialização automática é removida. Seus dados ficam em `%LOCALAPPDATA%\ClaudeNexus`, a menos que você responda *Sim* quando ele perguntar.

## Onde ficam as coisas

| O quê | Onde |
|---|---|
| Aplicativo | `%LOCALAPPDATA%\Programs\Claude Nexus` |
| Ajustes, histórico, memória, chats importados, registros e voz | `%LOCALAPPDATA%\ClaudeNexus` |

## O que funciona, o que é experimental e o que não existe

**Funcional** (testado conforme o [relatório](docs/testes.md)): guarda do mouse e do teclado, avatar e vida própria, painel, conversa, continuação de conversas do Claude Code, chamado por voz, ações liberadas com desfazer, abrir programas do menu Iniciar, pesquisar na web, volta à aba do Claude, avisos do Claude Code deste computador, histórico, memória opcional, pausa, início automático, instalador e atualização automática.

**Experimental** (feito, mas falta uma prova em uso real): ordens do celular do começo ao fim, que dependem da sua conta e do seu aparelho, e leitura das respostas em voz alta com a voz do Windows.

**Não existe, por limite da Anthropic:**
- Ler os chats do `claude.ai` sozinho. Para procurar neles, importe a exportação oficial em Ajustes. Sem ela, o Nexus abre o Claude Desktop com um pedido pronto para procurar.
- Avisos de chats do `claude.ai` e de sessões na nuvem. Esses serviços não enviam eventos a outros programas; use as notificações do app Claude.

**Só com o controle total ligado** (em Ferramentas): terminal, administrador e ordens do celular sem tocar em *Permitir*. Leia antes o [que isso significa](docs/permissoes.md#controle-total).

**Não existe nesta versão:** passar pela tela de senha do Windows e assinatura digital.

## Atualizações

A cada hora o Nexus procura uma versão nova nas publicações deste repositório, baixa, confere o SHA-512 e instala quando você se afasta do computador. O repositório precisa estar público para isso funcionar. Para publicar uma versão: mude o número em `package.json`, descreva em `NOVIDADES.json` e envie para `main`. A publicação só acontece se os testes no Windows passarem, incluindo o de instalar e se atualizar.

## Custos

- O aplicativo e o módulo de voz são gratuitos. Nenhuma API paga é usada: o Nexus remove as chaves de API do ambiente antes de chamar o Claude Code.
- As conversas consomem os limites do seu plano do Claude, como qualquer uso do Claude Code.

## Compilar do código

Precisa do Node.js 22.12 ou mais novo. Os parâmetros abaixo valem só para cada execução e não mudam a política do Windows.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Diagnose.ps1
```

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Setup.ps1
```

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Build.ps1 -Instalador
```

| Script | Função |
|---|---|
| `Diagnose.ps1` | Mostra se o computador atende aos requisitos. Só leitura |
| `Setup.ps1` | Instala Node.js e pacotes; com `-ClaudeCode`, só o Claude Code. Pede confirmação |
| `Build.ps1` | Compila; com `-Instalador`, gera o EXE em `release\` |
| `Start.ps1` | Abre o Nexus |
| `Test.ps1` | Roda os testes; com `-PontaAPonta`, inclui os que abrem o app |
| `Uninstall.ps1` | Remove o Nexus; com `-ApagarDados`, também os dados, após confirmar |

## Documentação

[Arquitetura](docs/arquitetura.md) · [Permissões](docs/permissoes.md) · [Testes](docs/testes.md) · [Celular](docs/celular.md) · [Ferramentas e licenças](docs/inventario.md) · [Decisões](docs/decisoes.md)
