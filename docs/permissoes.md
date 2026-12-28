# Matriz de permissões

Em Ferramentas, *Liberar todos os programas e ações* vem ligado. Com ele, toda operação da lista roda na hora. Desligado, vale a última coluna.

| Operação | Liberado | Com aprovação ligada: você pede / o Claude propõe |
|---|---|---|
| Listar programas | executa | executa / executa |
| Abrir o Claude, pesquisar ou abrir uma página | executa | executa / pede aprovação |
| Listar ou focar janelas | executa | executa / pede aprovação |
| Abrir programa, abrir arquivo, criar documento | executa | executa / pede aprovação |
| Ficar de guarda | executa | executa / pede aprovação |
| Organizar pasta (dá para desfazer) | executa | pede aprovação / pede aprovação |
| Desfazer organização | executa | pede aprovação / não pode propor |
| Qualquer outra coisa | não existe | descartada |

Não há operação para apagar, pagar, enviar mensagem ou instalar programa, nem no modo liberado. Com o Nexus pausado, tudo é recusado.

## Limites fixos

- **Pastas:** no modo liberado, Downloads, Documentos, Área de Trabalho, Imagens, Vídeos e Música, mais as que você acrescentar. Não podem ser liberadas a raiz do disco, as pastas do Windows, `AppData` e as de programas. Atalhos e links que saem da pasta são recusados.
- **Programas:** no modo liberado, tudo o que está no menu Iniciar, aberto sem argumentos. Um arquivo avulso de interpretador de comandos continua recusado.
- **Arquivos:** nada é sobrescrito nem apagado. Se o nome já existe no destino, o arquivo movido ganha um número, como `foto (2).jpg`; um documento novo é recusado.
- **Memória e contexto:** desligados por padrão. O contexto usa só o nome do programa liberado que está na frente, nunca o título da janela. A memória pode ser editada, exportada e apagada.
- **Microfone:** com o chamado ligado, fica aberto e a bolinha verde aparece embaixo do avatar. O som é analisado neste computador; o que vier sem “Parceiro” é descartado sem gravar nem enviar. Desliga em pausa e com o Windows bloqueado. Com o chamado desligado, abre só enquanto você segura o botão.
- **Conversas:** para achar um assunto, lê as conversas do Claude Code em `~/.claude/projects` e os chats que você importar. O índice fica só na memória do aplicativo.
- **Avisos:** acrescenta três entradas ao `settings.json` do Claude Code, com cópia em `settings.json.antes-do-nexus`. O aviso não aprova nem recusa nada. Desligar em Ajustes retira as entradas.

## Ordens do celular

Desligadas até você ativar. As ferramentas ficam em um endereço só deste computador (`127.0.0.1`), com senha sorteada na instalação, e recusam navegadores. O Claude Code guarda essa senha para a pasta `Documentos\Nexus`. As permissões da sessão ficam em um arquivo fora dessa pasta: terminal negado; foto da tela, mouse, teclado e fim da guarda sempre perguntam no celular. A tabela está em [celular.md](celular.md).

- **Guarda:** o processo que trava o teclado avisa só que houve uma tentativa. A tecla não é guardada, registrada nem enviada.
- **Tela:** a foto só é tirada depois do seu Permitir e não é gravada no computador.

## O que o Nexus não faz

Só escreve na área de transferência a sua própria frase, quando leva você a uma conversa que mora em outra janela. Não lê a área de transferência, não registra teclas, só captura a tela quando você permite pelo celular, não lê cookies nem tokens, não envia mensagens, não movimenta dinheiro, não instala programas e não age com a sessão bloqueada.

## Rede

| Destino | Quando |
|---|---|
| Servidores da Anthropic, pelo Claude Code oficial | Ao conversar ou pedir tarefa |
| `github.com/k2-fsa/sherpa-onnx` | Só ao baixar o módulo de voz, com SHA-256 conferido |
| `github.com/FilipeCapelasso/Nexu` | A cada hora, para procurar atualização |
| Navegador padrão | Quando você abre o Claude, pesquisa ou abre uma página |

O áudio e a transcrição ficam no computador.
