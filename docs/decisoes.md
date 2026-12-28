# Histórico de decisões

1. **Electron, não Tauri.** O instalador precisava ser gerado e testado fora do Windows. A documentação do Tauri desaconselha esse caminho. O custo é um aplicativo maior.
2. **Claude pelo Claude Code oficial.** É o caminho em que o app usa o seu próprio login sem tocar em senha, cookie ou token e sem API paga. As chaves de API são retiradas do ambiente para não gerar cobrança sem querer.
3. **O Claude propõe, o Nexus executa.** As ferramentas do Claude Code ficam desligadas. Ele devolve operações de uma lista fechada, que são validadas e aprovadas aqui.
4. **A política não recebe texto.** Assim, um texto malicioso em página ou documento não tem como conceder permissão.
5. **Sem captura de tela nem controle do mouse.** O Claude Desktop já tem o *Computer use* oficial. Refazer isso aqui traria muito risco e pouco ganho.
6. **Dispatch fora.** A documentação oficial informa que foi descontinuado.
7. **Remote Control só como atalho.** A Anthropic não publica eventos dessas sessões para outros programas, então o painel não finge acompanhar as tarefas do celular.
8. **Aba do Claude pela acessibilidade do Windows.** Na 0.1 dependia de uma extensão instalada à mão; agora funciona sem ela.
9. **Voz local com Whisper base.** O áudio não sai do computador. O modelo tem 208 MB e por isso é opcional.
10. **Tudo liberado por padrão, a pedido do dono.** Vale para a lista fechada de operações, com desfazer. Um botão em Ferramentas volta a pedir aprovação.
11. **Instalação por usuário, sem administrador.** O auxiliar de elevação que o empacotador inclui por padrão foi retirado.
12. **Sem assinatura digital.** Exige um certificado pago, que não foi contratado. O SHA-256 permite conferir o arquivo.
13. **Avatar original.** Espírito de porcelana com emendas douradas, cachecol e mãos soltas, desenhado por código. Não usa marca nem personagem da Anthropic.
14. **Escuta contínua só local.** A pedido do dono, o microfone fica aberto. Em troca, nada sem o chamado sai do processo de voz.
15. **Avisos por arquivo, sem porta de rede.** O Claude Code grava o aviso em uma pasta do Nexus, que o lê e apaga.
16. **Atualização pelo GitHub público.** Um repositório privado exigiria embutir uma credencial no aplicativo.
