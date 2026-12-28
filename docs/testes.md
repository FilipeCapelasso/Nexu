# Relatório de testes

Versão 0.2.1, 28/12/2026. A soma SHA-256 de cada instalador acompanha o arquivo publicado.

## Onde os testes rodaram

- **Windows real:** um Windows Server 2025 na nuvem do GitHub, com 2 núcleos e sem placa de vídeo. Roda sozinho a cada mudança enviada ao repositório, e **nada é publicado se algum teste falhar**.
- **Linux:** o mesmo código, no Electron, com o isolamento de processos ligado.
- **Claude Code oficial:** 2.1.358, com login de verdade, no Linux.

Seu computador não participou de nenhum teste.

## Baterias automáticas

| Bateria | Linux | Windows |
|---|---|---|
| Tipos (TypeScript) e unidade | 97 de 97 | 97 de 97 |
| Uso principal | 14 de 14 | 13 de 13 |
| Falhas e recuperação | 4 de 4 | 4 de 4 |
| Vida própria, conversas antigas, avisos, painel | 7 de 7 | 6 de 6 |
| Menu Iniciar, abas do Claude, avisos pelo PowerShell | não se aplica | 3 de 3 |
| Escala de tela 125 %, 150 % e 200 % | 3 de 3 | não rodou |
| Voz: baixar, ouvir o chamado, pesquisar, pausar | 1 de 1 | não rodou |
| Vulnerabilidades conhecidas (`npm audit`) | 0 | |

Nas duas colunas o Claude Code foi trocado por um simulador; o oficial foi testado à parte. O teste do mouse real só existe no Linux, e um teste de avisos tem uma versão própria para o Windows.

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

Desde a 0.2.1 o aplicativo **instalado** roda um autoteste no Windows antes de cada publicação: janelas, menu Iniciar, abas, atualizador e voz (baixar, transcrever e ligar a escuta). Se um item falhar, a versão não é publicada.

## Consumo

Medido no Windows, sem placa de vídeo e com 2 núcleos:

| Situação | Programa principal | Desenho do avatar |
|---|---|---|
| Parado no lugar | 3 % | 24 % |
| Passeando | 2 % | 43 % |
| Escondido | 2 % | 0 % |

Com placa de vídeo o desenho sai do processador, mas isso não foi medido. Sem ela, o avatar reduz sozinho a nitidez e os quadros.

Tempos de resposta na mesma máquina, com o Claude Code simulado: conversa em 0,6 s e busca da aba do Claude em 3,4 s. Com o Claude de verdade, some o tempo da resposta dele.

## Defeitos encontrados no Windows e corrigidos

- Com o banco de dados danificado, o app não abria: o Windows não deixa renomear um arquivo aberto.
- Ao fechar, sobrava um erro no registro.
- Sem placa de vídeo, o avatar consumia demais e travava o computador por instantes.
- Com o painel em primeiro plano, a atualização pronta nunca era instalada.
- A lista de programas desistia depois de uma única demora do Windows.

## Ainda sem prova

- Remote Control com o seu celular.
- Leitura em voz alta com as vozes do Windows.
- Mais de um monitor, com escalas diferentes.
- Título das abas do `claude.ai/code` quando você está conectado.

## Roteiro para o seu PC, cerca de 5 minutos

1. Confira em Ajustes se a versão é a 0.2.1 e clique em **Ativar tudo**.
2. Diga "Parceiro, pesquise motos usadas".
3. Abra o Claude no navegador, vá para outra aba e peça "abrir o Claude". Ele deve voltar para a aba que já existe.
4. Peça algo ao Claude Code que precise de permissão e troque de janela. Deve chegar um aviso.
5. Fique 15 segundos sem mexer no computador.
6. Bloqueie com Win+L e diga "Parceiro". Ele não deve responder.
