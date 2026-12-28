# Matriz de permissões

| Operação | Risco | Você pede direto | O Claude propõe | Dá para desfazer |
|---|---|---|---|---|
| Listar programas liberados | baixo | executa | executa | não se aplica |
| Listar janelas abertas | baixo | executa | pede aprovação | não se aplica |
| Focar uma janela | baixo | executa | pede aprovação | não se aplica |
| Abrir o Claude (site ou app) | baixo | executa | pede aprovação | não se aplica |
| Abrir um programa liberado | médio | executa | pede aprovação | não |
| Abrir um arquivo | médio | executa | pede aprovação | não |
| Criar documento | médio | executa | pede aprovação | apague o arquivo |
| Organizar pasta | alto | **pede aprovação** | **pede aprovação** | sim |
| Desfazer organização | alto | **pede aprovação** | não pode propor | não |
| Qualquer outra coisa | — | não existe | descartada | — |

Com o Nexus pausado, tudo é recusado.

## Limites fixos

- **Pastas:** só as que você liberar em Ferramentas. Não podem ser liberadas a raiz do disco, as pastas do Windows, `AppData` e as de programas. Atalhos e links que saem da pasta são recusados.
- **Programas:** só os que você liberar. Interpretadores de comandos, como PowerShell e Prompt, são recusados.
- **Arquivos:** nada é sobrescrito nem apagado. Se o nome já existe no destino, o arquivo movido ganha um número, como `foto (2).jpg`; um documento novo é recusado.
- **Memória e contexto:** desligados por padrão. O contexto usa só o nome do programa liberado que está na frente, nunca o título da janela. A memória pode ser editada, exportada e apagada.
- **Microfone:** abre só enquanto você segura o botão.

## O que o Nexus não faz

Não lê a área de transferência, não registra teclas, não captura a tela, não lê cookies nem tokens, não envia mensagens, não movimenta dinheiro, não instala programas e não age com a sessão bloqueada.

## Rede

| Destino | Quando |
|---|---|
| Servidores da Anthropic, pelo Claude Code oficial | Ao conversar ou pedir tarefa |
| `github.com/k2-fsa/sherpa-onnx` | Só ao baixar o módulo de voz, com SHA-256 conferido |
| Navegador padrão | Quando você abre o Claude ou uma página de ajuda |

O áudio e a transcrição ficam no computador.
