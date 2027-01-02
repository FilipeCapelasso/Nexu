# Histórico de decisões

1. **Electron, não Tauri.** O instalador precisava ser gerado e testado fora do Windows. A documentação do Tauri desaconselha esse caminho. O custo é um aplicativo maior.
2. **Claude pelo Claude Code oficial.** É o caminho em que o app usa o seu próprio login sem tocar em senha, cookie ou token e sem API paga. As chaves de API são retiradas do ambiente para não gerar cobrança sem querer.
3. **O Claude propõe, o Nexus executa.** As ferramentas do Claude Code ficam desligadas. Ele só chama as do Nexus, uma lista fechada, validada e decidida aqui.
4. **A política não recebe texto.** Assim, um texto malicioso em página ou documento não tem como conceder permissão.
5. **Tela, mouse e teclado só a pedido.** Até a 0.2 ficavam de fora. Entraram na 0.3 porque o dono pediu para comandar de longe e o Claude Code oficial não faz isso no Windows. Exigem o toque dele no celular, têm prazo e param diante de bancos, senhas e terminais. Com o controle total, da 0.5, não pedem antes.
6. **Dispatch fora.** A documentação oficial informa que foi descontinuado.
7. **Remote Control oficial como canal de ordens.** Ele cuida do login, do celular e das confirmações. O Nexus só entrega ferramentas fechadas, por um endereço local com senha. Um servidor próprio exigiria porta aberta ou serviço pago.
8. **Aba do Claude pela acessibilidade do Windows.** Na 0.1 dependia de uma extensão instalada à mão; agora funciona sem ela.
9. **Sem voz nem conversa no painel.** Existiram até a 0.4. O dono não usava, e o microfone ficava aberto o tempo todo. Saíram na 0.5, com 200 MB de módulo de voz. Os textos antigos ficam guardados até ele apagar.
10. **Tudo liberado por padrão, a pedido do dono.** Vale para a lista fechada de operações, com desfazer. Um botão em Ferramentas volta a pedir aprovação.
11. **Instalação por usuário, sem administrador.** O auxiliar de elevação que o empacotador inclui por padrão foi retirado.
12. **Sem assinatura digital.** Exige um certificado pago, que não foi contratado. O SHA-256 permite conferir o arquivo.
13. **Avatar original.** Na 0.4, a pedido do dono, só o rosto: máscara de titânio polido com coroa em V e energia vermelha, desenhada por código. Substituiu o espírito de porcelana. Não usa marca nem personagem da Anthropic.
14. **Gravação sempre à vista.** O dono pediu liberdade total para gravar. A marca vermelha no rosto é fixa, para ninguém por perto ser gravado sem ter como perceber.
15. **Avisos por arquivo, sem porta de rede.** O Claude Code grava o aviso em uma pasta do Nexus, que o lê e apaga.
16. **Atualização pelo GitHub público.** Um repositório privado exigiria embutir uma credencial no aplicativo.
17. **Guarda em processo separado.** Nenhum código de tecla sai desse processo. A pedido do dono, a guarda só termina por ordem do celular, e nada na tela diz como encerrá-la.
18. **Rapidez antes da busca perfeita.** Ao clicar no avatar, se a aba do Claude não aparece em menos de um segundo, abre o Claude. Às vezes isso cria uma aba a mais; esperar era pior.
19. **Controle total como escolha à parte.** Na 0.5, a pedido do dono: terminal, administrador e nenhum pedido de permissão. Vem desligado. O privilégio vem de uma tarefa do Windows, para a pergunta aparecer uma vez só. O terminal é uma ferramenta do Nexus, e não o do Claude Code, para cada comando ficar no Histórico e poder ser interrompido.
20. **Canal do celular em console escondido.** O Claude Code precisa de um console de verdade, então ele existe, mas a janela nunca aparece. Só volta a aparecer se o canal fechar logo ao abrir.
21. **Efeitos são só imagem.** Travar o Windows de verdade poderia fazer o dono perder trabalho. O efeito cobre a tela, segura o mouse e o teclado e sempre tem prazo e saída.
22. **Atualização não interrompe a guarda.** Instalar solta o mouse e o teclado por cerca de 1 minuto. Sozinho, o Nexus espera; por ordem do celular, atualiza e volta à guarda.
