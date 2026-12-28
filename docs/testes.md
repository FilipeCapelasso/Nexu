# Relatório de testes

Versão 0.1.0, 28/12/2026. Instalador com SHA-256 `8de81e65f617a76b552574566e90481fb1a4203d3fba4b37de0855ad6dcd5df5`.

## Onde os testes rodaram

O desenvolvimento aconteceu em um computador Linux na nuvem, sem acesso ao seu PC. **Nada foi testado em um Windows real.** Foram três ambientes:

- **Linux:** o mesmo código, no Electron, com o isolamento de processos ligado.
- **Wine 12.0-rc3:** o instalador e o programa de Windows de verdade, rodando em um emulador do Windows, sem placa de vídeo.
- **Wine 9:** só as funções do Windows, chamadas pelo código do app.

## Resultado das baterias automáticas

| Bateria | Resultado |
|---|---|
| Tipos (TypeScript) | sem erros |
| Unidade | 53 de 53 |
| Uso principal | 14 de 14 |
| Falhas e recuperação | 4 de 4 |
| Escala de tela 125 %, 150 % e 200 % | 3 de 3 |
| Extensão do navegador, com o site do Claude simulado | 1 de 1 |
| Voz completa: baixar, conferir, ouvir, transcrever, remover | 1 de 1 |
| Vulnerabilidades conhecidas nas dependências (`npm audit`) | 0 |

## Critérios de aceitação

| Critério | Situação | Prova |
|---|---|---|
| Avatar transparente, sem moldura | passou | Linux e Wine 12 |
| Avatar 3D | passou no Linux | No Wine não há placa de vídeo, então apareceu o rosto 2D. **Falta ver o 3D no Windows** |
| Sempre à frente | configurado | **Falta conferir no Windows** com outras janelas abertas |
| Arraste e clique | passou | Mouse real no Linux; no Wine 12, moveu exatamente o deslocamento pedido e abriu o painel |
| Escala de tela | passou no Linux | **Falta conferir no Windows** com monitores de escalas diferentes |
| Voltar à aba existente e alternativa | passou com site simulado | **Falta usar com o `claude.ai` real** |
| Início com o Windows | passou no Wine 12 | Registro criado ao ligar, removido ao desinstalar, estado correto ao reinstalar. **Falta um login real** |
| Pausa e saída | passou | Linux; pausa também no Wine 12 |
| Sem internet | passou | Avisa e mantém as tarefas locais |
| Falha do Claude (sem login, sem instalação, demora, resposta inválida) | passou | Com um simulador do Claude Code |
| Conversa e proposta de tarefa com o Claude real | passou | Claude Code 2.1.358 oficial, no Linux. **Falta no Windows** |
| Sem placa de vídeo | passou | Linux e Wine 12 |
| Cancelamento | passou | No meio de uma organização de pasta |
| Operação não autorizada é recusada | passou | Operação inventada, pasta não liberada, canal inexistente, avatar tentando aprovar |
| Texto malicioso não concede permissão | passou | A política não recebe texto |
| Bloqueio da sessão | passou no Linux, com evento simulado | **Falta com Win+L** |
| Registros sem conversa nem segredos | passou | |
| Recuperação após queda e banco danificado | passou | |
| Organizar e desfazer com acentos | passou | Linux e Wine 9 |
| Listar e focar janelas | passou | Wine 9, com o Bloco de Notas. A leitura da janela da frente trava no Wine 9 por um defeito dele; foi testada com uma chamada adaptada |
| Console do Remote Control abre e o fim é percebido | passou | Wine 9, com um programa no lugar do Claude Code |
| **Remote Control com celular** | **não testado** | Precisa do seu login e do seu aparelho |
| Voz: transcrição | passou | Fala sintética em português, frase inteira correta, microfone simulado no Linux. Transcrição também no Wine 9, com 1 palavra diferente. **Falta a sua voz** |
| Ler respostas em voz alta | **não testado** | Depende das vozes do Windows |
| Instalar, abrir, desinstalar sem administrador | passou | Wine 12, vários ciclos, o último com este instalador. Atalhos criados e removidos, dados mantidos |
| Scripts PowerShell | sintaxe conferida nos 6 | `Diagnose.ps1` executado no PowerShell para Linux. **Os outros 5 não foram executados no Windows** |

## Consumo em repouso

Medido por 12 s no Linux, 4 núcleos, com o vídeo calculado pelo processador. Com placa de vídeo, a parte gráfica tende a pesar bem menos no processador, mas isso não foi medido.

| Modo | Processador | Memória somada dos processos |
|---|---|---|
| Avatar 3D, sem placa de vídeo | 22 % | 675 MB |
| Avatar 3D, modo econômico | 12 % | 674 MB |
| Rosto 2D | menos de 1 % | 535 MB |

A soma conta mais de uma vez a memória que os processos compartilham, então o uso real é menor.

## Defeitos encontrados e corrigidos

- O clique no avatar dependia de um único aviso do Windows, que pode ser bloqueado. Agora há uma segunda verificação, pela posição do cursor.
- Com o computador ocupado, o avatar ficava para trás do mouse ou não se movia.
- Em telas com escala fracionada, o tamanho lido após o arraste era regravado já arredondado.
- Ao reinstalar, *Iniciar junto com o Windows* aparecia ligado sem estar.
- O app contatava um servidor do Google para baixar dicionários de ortografia. O corretor foi desligado.
- O retorno da suspensão podia tirar a pausa com a tela ainda bloqueada.
- Havia 8 alertas de segurança em ferramentas de compilação.

## Roteiro para o seu PC, cerca de 5 minutos

1. Instale e veja se o rosto 3D aparece e fica à frente de outras janelas.
2. Arraste o avatar, também para outro monitor, e clique para abrir o painel.
3. Entre no Claude e faça uma pergunta.
4. Crie uma pasta de teste com cópias de arquivos, libere-a em Ferramentas, organize e desfaça.
5. Bloqueie com Win+L e desbloqueie. O histórico não deve mostrar nada executado nesse intervalo.
6. Baixe o módulo de voz e fale uma frase.
7. Siga o [guia do celular](celular.md).
