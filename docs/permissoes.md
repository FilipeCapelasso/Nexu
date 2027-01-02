# Matriz de permissões

Em Ferramentas, *Liberar todos os programas e ações* vem ligado. Com ele, toda operação da lista roda na hora. Desligado, vale a última coluna.

| Operação | Liberado | Com aprovação ligada: você pede / o Claude propõe |
|---|---|---|
| Listar programas | executa | executa / executa |
| Abrir o Claude, pesquisar ou abrir uma página | executa | executa / pede aprovação |
| Listar ou focar janelas | executa | executa / pede aprovação |
| Abrir programa, arquivo ou pasta, criar documento ou pasta | executa | executa / pede aprovação |
| Minimizar, maximizar ou fechar janela | executa | executa / pede aprovação |
| Volume e música, abrir uma página das Configurações | executa | executa / pede aprovação |
| Mover, renomear ou copiar arquivo | executa | executa / pede aprovação |
| Mandar arquivo para a Lixeira | executa | pede aprovação / pede aprovação |
| Bloquear, suspender, reiniciar ou desligar | executa; desligar e reiniciar esperam 30 s e dá para cancelar | pede aprovação / pede aprovação |
| Capturar ou gravar a tela e o som, efeito de tela, travar mouse e teclado | executa | executa / pede aprovação |
| Parar a gravação, tirar o efeito ou a trava | executa | executa / executa |
| Ficar de guarda | executa | executa / pede aprovação |
| Organizar pasta (dá para desfazer) | executa | pede aprovação / pede aprovação |
| Desfazer organização | executa | pede aprovação / não pode propor |
| Qualquer outra coisa | não existe | descartada |

Não há operação pronta para apagar de vez, pagar, enviar mensagem ou instalar programa. Pela tela, o celular pode fazer o que você pedir em programas comuns, com os limites abaixo. Com o Nexus pausado, tudo é recusado.

## Controle total

Desligado até você ligar, em Ferramentas. Ligado, o que você pedir pelo celular acontece sem nenhum pedido de permissão.

- **Terminal:** o Claude ganha a ferramenta `terminal`, que roda um comando por vez no PowerShell, sem janela, com prazo de até 30 minutos. O terminal próprio do Claude Code continua negado: assim todo comando passa pelo Nexus e fica no Histórico.
- **Administrador:** ao ligar, o Windows pergunta uma vez. O Nexus cria a tarefa `ClaudeNexus` e passa a abrir por ela, com privilégio. Navegador, programas e arquivos que ele abre continuam com a permissão comum. Desligar apaga a tarefa; desinstalar também.
- **Arquivos e programas:** qualquer pasta, inclusive a raiz dos discos e as do Windows, e qualquer tipo de arquivo. Apagar continua sendo mandar para a Lixeira; apagar de vez só pelo terminal.
- **Mouse e teclado:** qualquer tecla ou atalho, sem pedir antes, com até 60 passos em uma ordem só.
- **Janelas do sistema:** ele também clica e digita em terminais, Gerenciador de Tarefas e janelas de administrador.
- **Banco e senhas:** continua parando quando há uma dessas janelas à vista, a não ser que você ligue *Agir também com banco e senhas na tela*.
- **Parar:** Ctrl+Alt+Espaço larga o mouse, encerra os comandos, tira efeitos e travas e salva a gravação. Só não encerra a guarda.
- **O que não muda:** a tela de senha do Windows, a pausa e a instrução de não digitar senhas.

O risco é real. Quem entrar na sua conta do Claude manda no computador inteiro. Um texto malicioso em um site pode tentar enganar o Claude, e não há mais um pedido de permissão no caminho. E o programa fica em uma pasta do seu usuário: um vírus que já estivesse no computador poderia trocá-lo e ganhar o privilégio. Ligue só no seu computador, com a conta do Claude protegida por verificação em duas etapas, e tenha cópia do que importa.

## Limites fixos

Os limites de pastas, programas e arquivos abaixo não valem com o controle total ligado.

- **Pastas:** no modo liberado, Downloads, Documentos, Área de Trabalho, Imagens, Vídeos e Música, mais as que você acrescentar. Não podem ser liberadas a raiz do disco, as pastas do Windows, `AppData` e as de programas. Atalhos e links que saem da pasta são recusados.
- **Programas:** no modo liberado, tudo o que está no menu Iniciar, aberto sem argumentos. Um arquivo avulso de interpretador de comandos continua recusado.
- **Arquivos:** nada é sobrescrito. Apagar é sempre mandar para a Lixeira. Se o nome já existe no destino, o arquivo movido ganha um número, como `foto (2).jpg`; um documento novo é recusado.
- **Contexto:** desligado por padrão. Usa só o nome do programa liberado que está na frente, nunca o título da janela.
- **Microfone:** abre só durante uma gravação em que você pediu o microfone.
- **Avisos:** acrescenta três entradas ao `settings.json` do Claude Code, com cópia em `settings.json.antes-do-nexus`. O aviso não aprova nem recusa nada. Desligar em Ajustes retira as entradas.

## Tela, som e efeitos

- **Captura:** PNG na resolução real, de todos os monitores, de um só ou de uma janela.
- **Gravação:** vídeo MP4 de até 60 quadros por segundo, com o som do computador, do microfone, dos dois ou de nenhum; ou só o som. Tem prazo, de até 4 horas. Ela é salva se o prazo acabar, se o disco encher, se você pausar, bloquear o Windows ou fechar o Nexus.
- **Marca no rosto:** durante a gravação o rosto fica na tela com uma marca vermelha e o tempo. Não há como escondê-la. O rosto não sai no vídeo, a menos que você peça.
- **Gravar outras pessoas** sem avisar pode ser crime. Avise quem estiver por perto.
- **Efeitos:** são só imagem por cima da tela. Nada é alterado no Windows. Duram no máximo 1 hora. *Travado*, *tela preta* e *tela azul* também seguram o mouse e o teclado. *Glitch*, *estática* e *tremor* piscam rápido: evite perto de quem tem epilepsia fotossensível.
- **Travas:** mouse, teclado ou os dois, por até 1 hora.
- **Saída:** Ctrl+Alt+Espaço tira efeito e trava na hora. Ctrl+Alt+Del também funciona: o Windows não deixa nenhum programa segurar esse atalho.
- **Banco e senhas:** a proteção vale para o que o Claude vê. Uma captura ou gravação que você pediu registra tudo o que está na tela.

## Ordens do celular

Desligadas até você ativar. As ferramentas ficam em um endereço só deste computador (`127.0.0.1`), com senha sorteada na instalação, e recusam navegadores. O Claude Code guarda essa senha para a pasta `Documentos\Nexus`. As permissões da sessão ficam em um arquivo fora dessa pasta. Sem o controle total: terminal negado; foto da tela, mouse, teclado e fim da guarda sempre perguntam no celular. A tabela está em [celular.md](celular.md).

- **Guarda:** o processo que trava o teclado avisa só que houve uma tentativa. A tecla não é guardada, registrada nem enviada.
- **Tela:** a foto só é tirada depois do seu Permitir e não é gravada no computador.

## O que o Nexus não faz

Não lê a área de transferência, não registra teclas, só captura a tela quando você pede algo que precisa dela, não lê cookies nem tokens e não age com a sessão bloqueada. Sem o controle total, não usa o terminal, mesmo que você peça.

## Rede

| Destino | Quando |
|---|---|
| Servidores da Anthropic, pelo Claude Code oficial | Quando você manda uma ordem pelo celular |
| `github.com/FilipeCapelasso/Nexu` | A cada 15 minutos, para procurar atualização |
| Navegador padrão | Quando você abre o Claude, pesquisa ou abre uma página |

Capturas, vídeos e áudios ficam no computador. O Nexus não os envia a ninguém.
