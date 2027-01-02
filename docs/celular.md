# Mandar ordens do celular

Você escreve no app Claude do celular, o Nexus confirma e faz no computador. O caminho é o **Remote Control oficial** do Claude Code, com a sua conta. O computador só faz conexões de saída: nenhuma porta fica aberta para a internet.

> O caminho inteiro, do seu celular até o seu computador, só pode ser testado com o seu login. O que foi testado está no [relatório](testes.md).

## O que é preciso

- Plano Pro, Max, Ultra, Team ou Enterprise. Chave de API não serve.
- Claude Code 2.1.321 ou mais novo, com login feito no computador. Se for mais antigo, o Nexus atualiza sozinho.
- App Claude no celular, com a **mesma conta**.
- Computador ligado, com internet e fora da tela de senha.

## Ativar, uma vez só, na frente do computador

1. No painel, aba **Celular**, clique em *Ativar ordens do celular*.
2. Abre uma janela preta do Claude Code. Na primeira vez ela pergunta se você confia na pasta `Nexus` e se quer ligar o Remote Control. Na primeira, desça com a seta até *Yes* e aperte Enter; na segunda, `y` e Enter.
3. Aperte a **barra de espaço** nessa janela para ver o QR code e aponte a câmera do celular.
4. No app Claude, em **Code**, aparece a sessão **Nexus**. É nela que você escreve. Não é um chat comum: chats comuns não alcançam o seu computador.

Para o celular tocar quando ele precisar de você, digite `/config` em uma sessão do Claude Code no computador e ligue as notificações *push*.

Depois disso o Nexus abre o canal sozinho ao iniciar com o Windows e o reabre quando a internet volta, **sem janela**. Para ver o QR code outra vez, use *Mostrar a janela e o QR code*. Se o canal fechar logo ao abrir, a janela volta a aparecer, para você ler o motivo.

## Exemplos

- “Fica de olho no meu computador e me avisa se alguém mexer.”
- “Pesquisa em vários sites como este *(cole o link)* e separa ideias para o nosso projeto.”
- “Acha a planilha de clientes e abre no computador.”
- “Abre o Bloco de Notas e escreve um recado para quem estiver aí.”
- “Grava a tela com o som por 10 minutos.” Depois: “para a gravação”.
- “Simula um glitch por 15 segundos.” ou “Faz o computador parecer travado.”
- “Trava o mouse por 5 minutos.”
- “Vai para o canto de cima e faz cara de raiva.”
- “Pode liberar o computador.”
- “Atualiza o Nexus.”

As pesquisas ficam em `Documentos\Nexus\pesquisas`.

## O que ele pode fazer

A tabela vale com o **controle total** desligado. Com ele ligado, em Ferramentas, nada pede *Permitir* e o terminal entra: veja [permissões](permissoes.md#controle-total).

| Na hora | Só com o seu toque em *Permitir*, no celular | Nunca |
|---|---|---|
| Ver o estado do computador e atualizar o Nexus | Tirar foto da tela | Usar o terminal |
| Mudar volume e música, criar pasta, minimizar e maximizar janelas | Ler, mover, renomear ou mandar arquivos para a Lixeira; fechar janelas; bloquear, reiniciar ou desligar | |
| Abrir programas, sites, pastas e arquivos | Usar o mouse e o teclado, por até 30 minutos | Passar pela tela de senha |
| Procurar arquivos pelo nome e organizar pastas | Terminar a guarda | Olhar ou mexer com uma janela de banco, pagamento ou senhas à vista |
| Parar gravação, efeito ou trava; mover o rosto e mudar a expressão | Capturar ou gravar a tela e o som, mostrar efeitos, travar o mouse e o teclado | |
| Pesquisar na web e salvar em `pesquisas` | Ler ou mudar outros arquivos | Digitar em terminal, Executar ou editor do registro |
| Mostrar um texto na tela | | |
| Começar a guarda e contar tentativas | | |

A proteção de bancos e senhas olha o título das janelas. É uma ajuda, não uma garantia: feche o que for sensível antes de sair.

A foto da tela vai para o Claude, como qualquer imagem que você manda numa conversa. Para desligar isso de vez, use *Deixar o celular pedir a tela, o mouse e o teclado*, na aba Celular.

## Guarda

O mouse e o teclado físicos param de funcionar. Quem mexe no mouse vê o Nexus correr, ficar bravo e prender o cursor. Quem digita vê o aviso “Não pode mexer no teclado até a segunda ordem.” No celular, chega o horário e o número de tentativas, nunca o que foi digitado.

**Só uma ordem sua pelo celular libera:** mande “pode liberar” e toque em Permitir. Se o Nexus estiver no meio de uma espera, pode levar até 5 minutos; tocar em parar e mandar de novo é imediato.

Durante a guarda, o painel some e não dá para pausar nem fechar o programa pelo computador. Por isso ela só começa com as ordens do celular prontas.

Tenha também uma senha no Windows. A guarda cuida do mouse e do teclado; quem protege os arquivos é a senha.

Durante a guarda o Nexus não se atualiza sozinho, porque o mouse e o teclado ficariam livres por cerca de 1 minuto. Ele avisa no celular que há versão nova. Se você mandar atualizar, a guarda volta sozinha depois.

## Desligar

Aba Celular, *Desligar ordens do celular*. Se perder o celular, saia das sessões também nas configurações da sua conta do Claude.

## Outros limites

- Com o Windows na tela de senha, nada funciona até alguém entrar. O Nexus evita que o computador suspenda, mas não que ele peça senha se você configurou assim.
- Sem internet por cerca de 10 minutos, o canal fecha. O Nexus abre outro quando ela volta, e no celular aparece uma sessão nova.
- Quando o Nexus se atualiza, a sessão do celular cai por cerca de 1 minuto. Depois, use a sessão **Nexus** mais nova da lista.
- Vigiar e pesquisar por horas consome o limite do seu plano.
- *Programar pelo celular*, no fim da aba, abre outra sessão em uma pasta de projeto. Nela valem as permissões normais do Claude Code.
