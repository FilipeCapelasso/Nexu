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
| Ler arquivo de texto, ver a tela, usar o mouse e o teclado pela conversa | executa | não existe |
| Ficar de guarda | executa | executa / pede aprovação |
| Organizar pasta (dá para desfazer) | executa | pede aprovação / pede aprovação |
| Desfazer organização | executa | pede aprovação / não pode propor |
| Qualquer outra coisa | não existe | descartada |

Não há operação pronta para apagar de vez, pagar, enviar mensagem ou instalar programa. Pela tela, a conversa pode fazer o que você pedir em programas comuns, com os limites abaixo. Com o Nexus pausado, tudo é recusado.

## Controle total

Desligado até você ligar, em Ferramentas. Ligado, o que você pedir pelo celular ou pela conversa acontece sem nenhum pedido de permissão.

- **Terminal:** o Claude ganha a ferramenta `terminal`, que roda um comando por vez no PowerShell, sem janela, com prazo de até 30 minutos. O terminal próprio do Claude Code continua negado: assim todo comando passa pelo Nexus e fica no Histórico.
- **Administrador:** ao ligar, o Windows pergunta uma vez. O Nexus cria a tarefa `ClaudeNexus` e passa a abrir por ela, com privilégio. Navegador, programas e arquivos que ele abre continuam com a permissão comum. Desligar apaga a tarefa; desinstalar também.
- **Janelas do sistema:** ele também clica e digita em terminais, Gerenciador de Tarefas e janelas de administrador.
- **Banco e senhas:** continua parando quando há uma dessas janelas à vista, a não ser que você ligue *Agir também com banco e senhas na tela*.
- **Parar:** Ctrl+Alt+Espaço interrompe a conversa, o mouse e os comandos, mesmo os que vieram do celular.
- **O que não muda:** a tela de senha do Windows, a pausa e a instrução de não digitar senhas.

O risco é real. Quem entrar na sua conta do Claude manda no computador inteiro. Um texto malicioso em um site pode tentar enganar o Claude, e não há mais um pedido de permissão no caminho. E o programa fica em uma pasta do seu usuário: um vírus que já estivesse no computador poderia trocá-lo e ganhar o privilégio. Ligue só no seu computador, com a conta do Claude protegida por verificação em duas etapas, e tenha cópia do que importa.

## Limites fixos

Com o controle total ligado, o terminal passa por cima dos limites de pastas, programas e arquivos abaixo.


- **Pastas:** no modo liberado, Downloads, Documentos, Área de Trabalho, Imagens, Vídeos e Música, mais as que você acrescentar. Não podem ser liberadas a raiz do disco, as pastas do Windows, `AppData` e as de programas. Atalhos e links que saem da pasta são recusados.
- **Programas:** no modo liberado, tudo o que está no menu Iniciar, aberto sem argumentos. Um arquivo avulso de interpretador de comandos continua recusado.
- **Arquivos:** nada é sobrescrito. Apagar é sempre mandar para a Lixeira. Se o nome já existe no destino, o arquivo movido ganha um número, como `foto (2).jpg`; um documento novo é recusado.
- **Memória e contexto:** desligados por padrão. O contexto usa só o nome do programa liberado que está na frente, nunca o título da janela. A memória pode ser editada, exportada e apagada.
- **Microfone:** com o chamado ligado, fica aberto e a bolinha vermelha aparece embaixo do avatar. O som é analisado neste computador; o que vier sem “Parceiro” é descartado sem gravar nem enviar. Desliga em pausa e com o Windows bloqueado. Com o chamado desligado, abre só enquanto você segura o botão.
- **Conversas:** para achar um assunto, lê as conversas do Claude Code em `~/.claude/projects` e os chats que você importar. O índice fica só na memória do aplicativo.
- **Avisos:** acrescenta três entradas ao `settings.json` do Claude Code, com cópia em `settings.json.antes-do-nexus`. O aviso não aprova nem recusa nada. Desligar em Ajustes retira as entradas.

## Ações pela conversa

Valem para o que você escreve no painel e para o que fala depois de “Parceiro”. O modo liberado é a permissão.

- **Ferramentas:** o Claude Code roda sem terminal e sem ferramentas próprias; só recebe as do Nexus (o `terminal` entra com o controle total), por um endereço local com senha sorteada a cada abertura.
- **Tela:** a foto é tirada quando o pedido precisa dela, vai para o Claude como uma imagem de conversa e não é gravada no computador.
- **Mouse e teclado:** o painel sai da frente enquanto ele trabalha. **Ctrl+Alt+Espaço** interrompe.
- **Para sozinho** quando há uma janela de banco, pagamento ou senhas à vista, e não digita em terminal, Executar ou editor do registro. Essa proteção olha o título das janelas: é uma ajuda, não uma garantia.
- **Guarda:** pela conversa ela só começa; quem termina é o celular.

## Ordens do celular

Desligadas até você ativar. As ferramentas ficam em um endereço só deste computador (`127.0.0.1`), com senha sorteada na instalação, e recusam navegadores. O Claude Code guarda essa senha para a pasta `Documentos\Nexus`. As permissões da sessão ficam em um arquivo fora dessa pasta. Sem o controle total: terminal negado; foto da tela, mouse, teclado e fim da guarda sempre perguntam no celular. A tabela está em [celular.md](celular.md).

- **Guarda:** o processo que trava o teclado avisa só que houve uma tentativa. A tecla não é guardada, registrada nem enviada.
- **Tela:** a foto só é tirada depois do seu Permitir e não é gravada no computador.

## O que o Nexus não faz

Só escreve na área de transferência a sua própria frase, quando leva você a uma conversa que mora em outra janela. Não lê a área de transferência, não registra teclas, só captura a tela quando você pede algo que precisa dela, não lê cookies nem tokens e não age com a sessão bloqueada. Sem o controle total, não usa o terminal, mesmo que você peça.

## Rede

| Destino | Quando |
|---|---|
| Servidores da Anthropic, pelo Claude Code oficial | Ao conversar ou pedir tarefa |
| `github.com/k2-fsa/sherpa-onnx` | Só ao baixar o módulo de voz, com SHA-256 conferido |
| `github.com/FilipeCapelasso/Nexu` | A cada hora, para procurar atualização |
| Navegador padrão | Quando você abre o Claude, pesquisa ou abre uma página |

O áudio e a transcrição ficam no computador.
