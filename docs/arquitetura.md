# Arquitetura

```
Avatar (janela 3D)  ─┐  só lê o estado          ┌─ Fila de tarefas ── Operações ── arquivos, janelas, programas
                     ├─ IPC validado ─ Controlador ─ Política (não recebe texto)
Painel (React)      ─┘                          ├─ Ferramentas em 127.0.0.1 ◄── Claude Code oficial ◄── app Claude no celular
                                                ├─ Estúdio (janelas de gravação e de efeito, só enquanto duram)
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
| Estúdio | `src/main/studio.ts`, `src/renderer/studio/`, `src/renderer/effect/` | Captura, gravação, efeitos e travas |

## Caminho de um pedido

1. A ordem chega do celular pelo Claude Code oficial, com o terminal dele negado e as ferramentas do Nexus ligadas (`src/core/tools.ts`).
2. O Claude chama uma ferramenta por vez, vê o resultado e decide o próximo passo.
3. O Nexus valida cada chamada. O que não está no contrato é recusado.
4. A política decide a partir do tipo de operação, de quem pediu e do estado de pausa. Ela não recebe texto; por isso nenhuma página, documento ou resposta consegue conceder permissão.
5. O plano mostra alvo, passos e impacto. No modo liberado a tarefa roda na hora; sem ele, só depois do seu *Aprovar*.
6. O resultado vem do que aconteceu de fato. Mover arquivos gera um registro que permite desfazer.

## Proteções

- Janelas com `sandbox`, `contextIsolation`, sem Node, sem navegação externa e com CSP que bloqueia rede e `eval`.
- A janela do avatar não tem canal para aprovar nem executar.
- O terminal só existe com o controle total. Fora dele, o `cmd.exe` só abre consoles com comandos fixos: `claude auth login` e `claude remote-control`.
- Só as janelas do estúdio recebem permissão para a tela e o microfone, e só enquanto existem.
- Nenhuma porta fica aberta para a rede. As ferramentas atendem só em `127.0.0.1`, com senha sorteada a cada abertura.
- Executável com fusíveis do Electron travados e verificação de integridade do pacote.
- Registros sem o texto das ordens e com segredos mascarados.
- O PowerShell é usado só com dois scripts fixos: listar o menu Iniciar e cuidar das abas do Claude.
- Aprovações abertas são encerradas ao bloquear o Windows.

## Vida própria

`src/main/life.ts` olha há quanto tempo ninguém mexe no computador. Depois de 12 s ele faz cara de tédio, e então voa por curvas até as bordas da tela e encena algo; depois de 5 min cochila. Quando você volta, ele volta ao lugar, a não ser que o cursor esteja perto dele. Fica quieto em tela cheia, pausado ou ocupado.

## Estúdio

- **Gravação:** uma janela escondida captura a tela pelo Chromium, em pixels reais, e codifica em H.264. Os pedaços vão para o disco a cada segundo; se algo falhar, o que já foi gravado fica.
- **Efeitos:** uma janela por monitor, com WebGL2. No Windows 10 2004 ou mais novo, glitch, estática, chuva de código e tremor deformam a tela ao vivo, porque a janela do efeito fica fora da captura. Com uma gravação em andamento, o efeito parte de uma foto, para aparecer no vídeo.
- **Travas:** o mesmo processo da guarda, com prazo e com Ctrl+Alt+Espaço como saída.

## Voltar à aba do Claude já aberta

O Nexus usa a acessibilidade do Windows para ler os títulos das abas do Chrome, Edge, Brave, Opera, Vivaldi e Firefox. O conteúdo das páginas não é lido. Se nenhuma aba tem o título do Claude, abre uma nova.

Para ser imediato, o auxiliar que lê as abas (`src/main/tabs.ts`) fica ligado desde o início, olha as abas quando o cursor chega perto do avatar e, se a aba do Claude já é a que está à vista no navegador, só traz a janela à frente. Se a leitura demora, o Nexus abre o Claude em vez de fazer você esperar.

## O rosto

`src/renderer/avatar/face.ts` esculpe as placas por código, sobre um núcleo que desenha olhos, boca e energia. `states.ts` guarda as cinco expressões de base (neutro, raiva, tédio, animado, trabalhando); todas as outras partem delas.

## Atualização

`src/main/updater.ts` usa o electron-updater com as publicações do GitHub. O endereço vem gravado no aplicativo e o pacote só é aceito se o SHA-512 conferir.

Um só relógio, a cada 5 segundos, decide tudo: procurar, recomeçar um download parado, instalar. Antes de instalar, o Nexus anota a pausa e a guarda, para devolvê-las ao reabrir, e deixa o vigia (`src/main/rescue.ts`): um PowerShell escondido, fora do processo do Nexus, que o reabre se ele e o instalador sumirem por 30 segundos. O vigia termina assim que o Nexus volta, ou em 15 minutos.
