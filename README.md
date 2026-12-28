# Claude Nexus 0.1.0

Assistente de mesa para Windows 10 e 11: um avatar 3D sempre à mão, um painel de conversa com o Claude e um conjunto fechado de tarefas locais que só rodam com a sua aprovação.

É um projeto pessoal e independente. Não é um produto da Anthropic.

![Estados do avatar](docs/img/avatar-estados.png)

## Instalar

1. Confira o instalador. O resultado precisa ser igual ao conteúdo de `ClaudeNexus-Setup-0.1.0.exe.sha256`:

   ```powershell
   Get-FileHash .\ClaudeNexus-Setup-0.1.0.exe -Algorithm SHA256
   ```

2. Abra o `ClaudeNexus-Setup-0.1.0.exe`. Ele instala só para o seu usuário e não pede administrador.
   O instalador **não tem assinatura digital**, porque isso exige um certificado pago. O Windows deve mostrar "O Windows protegeu o computador". Se o SHA-256 conferiu, use *Mais informações* e *Executar assim mesmo*.
3. Para conversar com o Claude, instale o Claude Code oficial, se ainda não tiver:

   ```powershell
   winget install --id Anthropic.ClaudeCode --exact --source winget
   ```

4. No painel do Nexus, use *Entrar no Claude*. O login acontece no próprio Claude Code; o Nexus não vê a senha.

Sem o Claude Code, o avatar, as tarefas locais e o atalho para o site do Claude continuam funcionando.

## Usar

| Para | Faça |
|---|---|
| Abrir o painel | Clique no avatar ou no ícone perto do relógio |
| Mover ou redimensionar | Arraste o rosto; use a roda do mouse sobre ele |
| Conversar | Aba Conversa, opção *Conversar* |
| Pedir uma ação | Aba Conversa, opção *Pedir tarefa*. O plano aparece antes e você aprova ou recusa |
| Falar | Segure *Segure para falar*. Na primeira vez, baixe o módulo de voz em Ajustes (208 MB) |
| Usar pelo celular | Aba Celular. Leia [docs/celular.md](docs/celular.md) |
| Iniciar com o Windows | Ajustes, *Iniciar junto com o Windows* (desligado por padrão) |

## Pausar, sair e desinstalar

- **Pausar:** botão *Pausar* no painel ou no menu do ícone perto do relógio. Pausado, o Nexus recusa qualquer tarefa. Ele também pausa sozinho quando você bloqueia o Windows.
- **Sair:** botão direito no avatar ou no ícone, *Sair*.
- **Desinstalar:** Configurações do Windows, Aplicativos, Claude Nexus. A inicialização automática é removida. Seus dados ficam em `%LOCALAPPDATA%\ClaudeNexus`, a menos que você responda *Sim* quando ele perguntar.

## Onde ficam as coisas

| O quê | Onde |
|---|---|
| Aplicativo | `%LOCALAPPDATA%\Programs\Claude Nexus` |
| Ajustes, histórico, memória, registros e voz | `%LOCALAPPDATA%\ClaudeNexus` |
| Extensão opcional do navegador | `%LOCALAPPDATA%\Programs\Claude Nexus\resources\extension` |

## O que funciona, o que é experimental e o que não existe

**Funcional** (testado conforme o [relatório](docs/testes.md)): avatar e estados, painel, conversa, tarefas com aprovação e desfazer, organizar pastas, abrir programas e arquivos liberados, listar e focar janelas, criar documentos `md`, `txt`, `html` e `csv`, histórico, memória opcional, transcrição de voz local, pausa, início automático, instalador e desinstalador.

**Experimental** (feito, mas falta uma prova em uso real): Remote Control pelo celular, leitura das respostas em voz alta com a voz do Windows, extensão que volta à aba já aberta do Claude.

**Não existe nesta versão:**
- Dispatch: a documentação oficial informa que foi descontinuado.
- Tarefas do celular dentro do painel: a Anthropic não oferece esses eventos a outros programas.
- Captura de tela, controle de mouse e teclado ou automação de outros programas. Para isso, o Claude Desktop tem o recurso oficial *Computer use*.
- Documentos do Word, Excel ou PowerPoint.
- Assinatura digital e atualização automática.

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
