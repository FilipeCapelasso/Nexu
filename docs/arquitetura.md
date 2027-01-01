# Arquitetura

```
Avatar (janela 3D)  ─┐  só lê o estado          ┌─ Fila de tarefas ── Operações ── arquivos, janelas, programas
                     ├─ IPC validado ─ Controlador ─ Política (não recebe texto)
Painel (React)      ─┘                          ├─ Claude Code oficial (processo separado, só com as ferramentas do Nexus)
                                                ├─ Voz (processo separado, tudo local)
                                                └─ SQLite, registros, bandeja
```

## Processos

| Parte | Onde | Papel |
|---|---|---|
| Controlador | `src/main/` | Janelas, bandeja, pausa, fila, integração com o Windows |
| Núcleo | `src/core/` | Política, fila, operações, banco, adaptador do Claude. Não depende do Electron |
| Contrato | `src/shared/contract.ts` | Todos os canais, operações e ajustes, com esquema Zod estrito |
| Avatar | `src/renderer/avatar/` | Three.js, com rosto 2D quando não há WebGL |
| Painel | `src/renderer/panel/` | React |
| Voz | `src/main/voice-worker.ts` | Whisper base em WebAssembly, em processo próprio |

## Caminho de um pedido

1. Pedidos simples, como “abre a calculadora”, são resolvidos aqui (`src/core/intent.ts`). O resto vai para o Claude Code oficial, com **todas as ferramentas dele desligadas** e só as do Nexus ligadas (`src/core/tools.ts`).
2. O Claude chama uma ferramenta por vez, vê o resultado e decide o próximo passo.
3. O Nexus valida cada chamada. O que não está no contrato é recusado.
4. A política decide a partir do tipo de operação, de quem pediu e do estado de pausa. Ela não recebe texto; por isso nenhuma página, documento ou resposta consegue conceder permissão.
5. O plano mostra alvo, passos e impacto. No modo liberado a tarefa roda na hora; sem ele, só depois do seu *Aprovar*.
6. O resultado vem do que aconteceu de fato. Mover arquivos gera um registro que permite desfazer.

## Proteções

- Janelas com `sandbox`, `contextIsolation`, sem Node, sem navegação externa e com CSP que bloqueia rede e `eval`.
- A janela do avatar não tem canal para aprovar nem executar.
- Não existe operação de shell. O único uso do `cmd.exe` abre um console visível com comandos fixos: `claude auth login` e `claude remote-control`.
- Nenhuma porta fica aberta para a rede. As ferramentas atendem só em `127.0.0.1`, com senha sorteada a cada abertura.
- Executável com fusíveis do Electron travados e verificação de integridade do pacote.
- Registros sem o texto das conversas e com segredos mascarados.
- O PowerShell é usado só com dois scripts fixos: listar o menu Iniciar e cuidar das abas do Claude.
- Aprovações abertas são encerradas ao bloquear o Windows.

## Vida própria

`src/main/life.ts` olha há quanto tempo ninguém mexe no computador. Depois de 12 s ele faz cara de tédio, e então voa por curvas até as bordas da tela e encena algo; depois de 5 min cochila. Quando você volta, ele volta ao lugar, a não ser que o cursor esteja perto dele. Fica quieto em tela cheia, pausado ou ocupado.

## Chamado por voz

O painel entrega o microfone em blocos de 0,1 s ao processo de voz. O Silero VAD detecta fala; só então o Whisper transcreve o primeiro segundo e meio. Sem o chamado, o trecho é descartado ali mesmo. Com ele, a frase inteira é transcrita e só o pedido sai do processo.

## Voltar à aba do Claude já aberta

O Nexus usa a acessibilidade do Windows para ler os títulos das abas do Chrome, Edge, Brave, Opera, Vivaldi e Firefox. O conteúdo das páginas não é lido. Se nenhuma aba tem o título do Claude, abre uma nova.

Para ser imediato, o auxiliar que lê as abas (`src/main/tabs.ts`) fica ligado desde o início, olha as abas quando o cursor chega perto do avatar e, se a aba do Claude já é a que está à vista no navegador, só traz a janela à frente. Se a leitura demora, o Nexus abre o Claude em vez de fazer você esperar.

## Conversa sempre pronta

`ClaudeLine`, em `src/core/claude.ts`, mantém um único processo do Claude Code. Ele começa quando o painel abre, antes da primeira mensagem, e atende as seguintes sem reiniciar.

## O rosto

`src/renderer/avatar/face.ts` esculpe as placas por código, sobre um núcleo que desenha olhos, boca e energia. `states.ts` guarda as cinco expressões de base (neutro, raiva, tédio, animado, trabalhando); todas as outras partem delas.

## Continuar conversas

`src/core/topics.ts` compara as palavras da sua frase com as conversas guardadas e dá mais peso às raras e às do título. Com semelhança suficiente, retoma a sessão com `claude --resume`. Se ela estiver aberta em outra janela, traz a janela à frente.

## Atualização

`src/main/updater.ts` usa o electron-updater com as publicações do GitHub. O endereço vem gravado no aplicativo e o pacote só é aceito se o SHA-512 conferir.
