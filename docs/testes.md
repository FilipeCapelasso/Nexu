# Relatório de testes

Versão 0.5.1, 02/01/2027. A soma SHA-256 de cada instalador acompanha o arquivo publicado.

## Onde os testes rodaram

- **Windows real:** um Windows Server 2025 na nuvem do GitHub, com 2 núcleos e sem placa de vídeo. Roda sozinho a cada mudança enviada ao repositório, e **nada é publicado se algum teste falhar**.
- **Linux:** o mesmo código, no Electron, com o isolamento de processos ligado.
- **Claude Code oficial:** 2.1.358, com login de verdade, no Linux.

Seu computador não participou de nenhum teste.

## Baterias automáticas

| Bateria | Linux | Windows |
|---|---|---|
| Tipos (TypeScript) e unidade | 130 de 130 | 130 de 130 |
| Uso principal | 12 de 12 | 11 de 11 |
| Falhas e recuperação | 5 de 5 | 5 de 5 |
| Vida própria, avisos, painel | 6 de 6 | 5 de 5 |
| Ordens do celular, controle total e guarda | 10 de 10 | 11 de 11 |
| Captura, gravação, efeitos e travas | 14 de 14, sem placa de som | 17 de 17, com placa de som virtual |
| Menu Iniciar, abas do Claude, avisos pelo PowerShell | não se aplica | 3 de 3 |
| Escala de tela 125 %, 150 % e 200 % | 3 de 3 | não rodou |
| Vulnerabilidades conhecidas (`npm audit`) | 0 nos pacotes do aplicativo | |

Há menos testes de unidade que antes porque a conversa e a voz saíram. Nas duas colunas o Claude Code foi trocado por um simulador; o oficial foi testado à parte. O teste do mouse real só existe no Linux, e um teste de avisos tem uma versão própria para o Windows.

## O que você pediu na 0.5.1

| Pedido | Situação | Prova |
|---|---|---|
| Procurar, baixar e instalar sozinho, sem você no computador | passou no Windows | O programa instalado achou a versão seguinte em um servidor local, baixou, instalou e reabriu como administrador em 35 s, sem clique |
| Não ficar sem o Nexus se a instalação falhar | passou no Windows | Com um instalador quebrado de propósito, o vigia reabriu a versão anterior, como administrador, 30 s depois |
| Guarda de volta depois de atualizar | passou no Linux e no Windows | Reaberto como se viesse de uma atualização, voltou à guarda com o mesmo aviso |
| Retomar sozinho sem internet ou com download parado | passou com relógio simulado | Nova tentativa em 5 minutos; download parado recomeça depois de 10 |
| “Atualiza o Nexus” pelo celular | passou em partes | A ferramenta chega ao atualizador, responde antes de fechar e instala. **Falta com o celular de verdade, incluindo ver a sessão nova aparecer** |

## O que você pediu na 0.5

| Pedido | Situação | Prova |
|---|---|---|
| Tudo automático, sem pedir permissão | passou com o simulador | Com o controle total ligado, as permissões da sessão do celular liberam todas as ferramentas do Nexus. O Claude Code oficial usou o terminal, no Linux. **Falta ver no seu celular que nada pergunta** |
| Administrador | passou no Windows, menos a pergunta | Aberto sem privilégio, o programa instalado passou a vez para a tarefa, voltou como administrador, se atualizou e continuou administrador. Desinstalar apagou a tarefa. **A janela em que o Windows pergunta Sim ou Não não existe na máquina de testes** |
| Sem a janela preta | passou com o simulador | O canal conectou em um console escondido, e nenhuma janela apareceu na lista do Windows. **Falta com o Remote Control de verdade** |
| Terminal | passou no Windows | Comando com acento e código de saída; interromper encerra na hora. Com o controle total desligado, é recusado |
| Liberdade de ações e movimentos | passou no Windows | Leu arquivos fora das pastas liberadas e fez 7 passos seguidos no Bloco de Notas em 1,7 s, com atalhos, sem pedir antes |
| Captura de tela | passou no Windows | PNG do tamanho exato da tela |
| Gravar a tela | passou no Windows | MP4 em H.264, do tamanho exato da tela, aberto de novo e lido até o fim. No Linux, a 1600 por 1000, saíram 58 quadros por segundo. **Falta a fluidez no seu computador** |
| Gravar o som | passou no Windows, com placa de som virtual | Um tom de 440 Hz tocado no computador foi reconhecido no arquivo, em estéreo de 48 kHz, também com o microfone junto. A primeira versão deixava estalos em 3 de 4 gravações com a máquina ocupada; corrigida, o computador, o microfone e os dois juntos saíram sem nenhum. **Falta com as suas caixas e o seu microfone** |
| Glitch, computador travado e os outros 6 efeitos | passou no Windows | Cada um cobriu a tela toda e saiu quando mandado. O *travado* difere pouco da tela real (5 em 255) |
| Bloqueios | passou no Windows | Com a trava, o cursor não se moveu. Soltou no prazo e com Ctrl+Alt+Espaço |
| Tirar a Conversa e a voz | passou | Painel com cinco abas; pedidos antigos são recusados e o microfone não abre |
| Tudo isso pedido ao Claude | passou no Linux | O Claude Code oficial gravou a tela, mostrou um glitch, moveu o rosto e parou a gravação a partir de uma frase só |

## O que você pediu na 0.4

A conversa e a voz, citadas aqui e na 0.2, saíram na 0.5.

| Pedido | Situação | Prova |
|---|---|---|
| Clique instantâneo no avatar | passou no Windows | Até a aba do Claude: 0,36 s na primeira vez e 0,04 s nas seguintes, no Edge com abas de teste. Antes eram 3,4 s. **Falta com o site do Claude de verdade** |
| Conversa mais rápida | passou | Resposta do simulador em 0,2 s no Windows (antes 0,6 s). Com o Claude de verdade, some o tempo da resposta dele |
| Qualquer pedido na conversa vira ação | parcial | No Windows, as ferramentas de janelas, arquivos e Bloco de Notas funcionaram pela conversa, com o Claude simulado. O Claude Code oficial, no Linux, viu e chamou ferramentas do mesmo tipo em um servidor de teste. **Falta com o seu login.** Desligar, reiniciar e suspender não foram executados |
| Rosto novo com cinco expressões | passou | Conferido em imagem, no 3D e no 2D. Sem placa de vídeo, desenhar um quadro custa cerca de 20 % menos que na 0.3 |

## O que você pediu na 0.3

| Pedido | Situação | Prova |
|---|---|---|
| Travar mouse e teclado | passou no Windows | Entrada simulada no sistema: o cursor não saiu do lugar e nenhuma tecla passou. Guarda de 80 s com 18 tentativas de cada tipo, todas contadas. **Falta com um mouse e um teclado físicos** |
| Correr até o mouse e segurar | passou | O avatar chega ao cursor e prende; conferido no Linux |
| Aviso para quem digita | passou no Windows | “Não pode mexer no teclado até a segunda ordem.”, sem nenhuma dica de como liberar |
| Só o celular libera | passou no Windows | Pausar, abrir o painel e entrar com a senha do Windows não encerram a guarda |
| Mexer no computador a distância | passou no Windows | Com a guarda ligada, abriu, digitou e salvou um texto com acentos no Bloco de Notas. Uma tecla física no meio não entrou no texto |
| Receber ordens de um chat no Claude | parcial | O Claude Code oficial conectou nas ferramentas do Nexus. As ordens foram enviadas pelo mesmo endereço que ele usa. **Falta com o seu login e o seu celular** |
| Pesquisar em vários sites | parcial | A sessão recebe as instruções e a permissão. **Falta uma pesquisa real pelo celular** |

A guarda falhava às vezes com o computador muito ocupado: com o processador cheio, passou em 3 de 6 repetições. Com prioridade alta e a trava renovada a cada segundo, passou em 6 de 6.

## O que você pediu na 0.2

| Pedido | Situação | Prova |
|---|---|---|
| Atualizar sozinho | passou no Windows | Instalou a 0.2.0, achou a 0.2.1 em um servidor local, baixou, instalou e reabriu em menos de 1 minuto, sem clique. Desinstalou e manteve os dados. Depois, com o repositório público, uma versão 0.1.99 instalada se trocou sozinha pela 0.2.0 vinda do GitHub em 43 s |
| Voltar para a aba aberta | passou no Windows | Microsoft Edge real com quatro abas de teste. **Falta com o site do Claude de verdade** |
| Todos os programas liberados | passou no Windows | 159 itens do menu Iniciar listados e um aberto |
| Continuar conversas antigas do Code | passou | Claude Code oficial: achou a conversa pelo assunto e lembrou de um código dito nela |
| Procurar nos chats do claude.ai | passou com arquivo de exemplo | O Claude não oferece leitura automática dos chats. Usa a sua exportação oficial |
| Atender por "Parceiro" | passou no Linux | Voz sintética. Não atendeu por *primeiro*, *terceiro*, *dinheiro* nem *janeiro*. **Falta a sua voz e o seu microfone** |
| Avisos de permissão | passou | Aviso pelo PowerShell no Windows, com acentos; aviso de término com o Claude Code oficial |
| Passear quando você para | passou | Sai, brinca, volta. Se o cursor está perto dele, fica onde está para você poder clicar |

## Falha da 0.2.0 no aplicativo instalado

A 0.2.0 saiu com um defeito: uma regra que diminui o instalador descartava parte do `koffi`, o módulo que conversa com as janelas do Windows. Voltar para a aba do Claude e trocar de janela falhavam no aplicativo instalado. As baterias não viram porque testam o código antes de empacotar. A mesma regra já existia na 0.1.0.

Desde a 0.2.1 o aplicativo **instalado** roda um autoteste no Windows antes de cada publicação: janelas, menu Iniciar, abas, atualizador, guarda, captura, gravação e efeito de tela. Se um item falhar, a versão não é publicada.

## Consumo

Medido na 0.3, no Windows, sem placa de vídeo e com 2 núcleos:

| Situação | Programa principal | Desenho do avatar |
|---|---|---|
| Parado no lugar | 3 % | 24 % |
| Passeando | 2 % | 43 % |
| Escondido | 2 % | 0 % |

Com placa de vídeo o desenho sai do processador, mas isso não foi medido. Sem ela, o avatar reduz sozinho a nitidez e os quadros.

Tempos de resposta na mesma máquina, na 0.4 e com o Claude Code simulado: conversa em 0,2 s e volta à aba do Claude em 0,04 a 0,36 s. Com o Claude de verdade, some o tempo da resposta dele.

## Defeitos encontrados no Windows e corrigidos

- Desligar as ordens do celular e sair logo em seguida podia deixar o console do Claude Code aberto, sem dono.
- Com o banco de dados danificado, o app não abria: o Windows não deixa renomear um arquivo aberto.
- Ao fechar, sobrava um erro no registro.
- Sem placa de vídeo, o avatar consumia demais e travava o computador por instantes.
- Com o painel em primeiro plano, a atualização pronta nunca era instalada.
- A lista de programas desistia depois de uma única demora do Windows.

## Ainda sem prova

- O controle total no seu computador: a pergunta do Windows, o canal escondido e uma ordem do celular sem *Permitir*. As ordens comuns você já confirmou que funcionam.
- Abrir o Nexus pelo atalho quando ele já está rodando como administrador. Talvez o painel não venha para a frente; clique no rosto.
- Atualizar sozinho um Claude Code antigo.
- Guarda com mouse e teclado físicos, e em tela de toque.
- Avisos lidos em voz alta com as vozes do Windows.
- Mais de um monitor, com escalas diferentes.
- Título das abas do `claude.ai/code` quando você está conectado.

## Roteiro para o seu PC, cerca de 5 minutos

1. Confira em Ajustes se a versão é a 0.5.1.
2. Em Ferramentas, *Ligar controle total*. O Windows pergunta se você permite: responda *Sim*. O Nexus reabre sozinho.
3. Com uma música tocando, mande do celular: “grava a tela com o som por 1 minuto”. Veja a marca vermelha no rosto e depois abra o vídeo em Vídeos, pasta Nexus.
4. Mande “simula um glitch por 10 segundos” e depois “faz o computador travar”. Aperte Ctrl+Alt+Espaço para sair.
5. Mande “trava o mouse por 1 minuto” e tente mexer.
6. Mande “abre o Bloco de Notas e escreve um recado”. O celular não deve pedir *Permitir*.
7. Mande “fica de olho no computador”, mexa no mouse e depois mande “pode liberar”.
