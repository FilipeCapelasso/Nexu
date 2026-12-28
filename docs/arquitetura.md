# Arquitetura

```
Avatar (janela 3D)  ─┐  só lê o estado          ┌─ Fila de tarefas ── Operações ── arquivos, janelas, programas
                     ├─ IPC validado ─ Controlador ─ Política (não recebe texto)
Painel (React)      ─┘                          ├─ Claude Code oficial (processo separado, sem ferramentas)
                                                ├─ Voz (processo separado, tudo local)
                                                └─ SQLite, registros, bandeja
```

## Processos

| Parte | Onde | Papel |
|---|---|---|
| Controlador | `src/main/` | Janelas, bandeja, pausa, fila, integração com o Windows |
| Núcleo | `src/core/` | Política, fila, operações, banco, adaptador do Claude. Não depende do Electron |
| Contrato | `src/shared/contract.ts` | Todos os canais, operações e ajustes, com esquema Zod estrito |
| Avatar | `src/renderer/avatar/` | Three.js, com rosto 2D quando não há WebGL |
| Painel | `src/renderer/panel/` | React |
| Voz | `src/main/voice-worker.ts` | Whisper base em WebAssembly, em processo próprio |

## Caminho de um pedido

1. No modo *Pedir tarefa*, o texto vai para o Claude Code oficial pela entrada padrão, com **todas as ferramentas dele desligadas**.
2. O Claude devolve uma proposta em JSON com até 5 operações.
3. O Nexus valida cada operação. O que não está no contrato é descartado.
4. A política decide a partir do tipo de operação, de quem pediu e do estado de pausa. Ela não recebe texto; por isso nenhuma página, documento ou resposta consegue conceder permissão.
5. O plano mostra alvo, passos e impacto. Só depois do seu *Aprovar* a tarefa roda.
6. O resultado vem do que aconteceu de fato. Mover arquivos gera um registro que permite desfazer.

## Proteções

- Janelas com `sandbox`, `contextIsolation`, sem Node, sem navegação externa e com CSP que bloqueia rede e `eval`.
- A janela do avatar não tem canal para aprovar nem executar.
- Não existe operação de shell. O único uso do `cmd.exe` abre um console visível com dois comandos fixos: `claude auth login` e `claude remote-control`.
- Nenhuma porta de rede é aberta.
- Executável com fusíveis do Electron travados e verificação de integridade do pacote.
- Registros sem o texto das conversas e com segredos mascarados.
- Aprovações abertas são encerradas ao bloquear o Windows.

## Voltar à aba do Claude já aberta

Um programa comum não enxerga as abas do navegador. Sem a extensão, o Nexus abre `claude.ai` no navegador padrão. Com a extensão opcional, que só tem acesso a `claude.ai`, a aba existente recebe o foco. Para instalar: Ajustes, *Abrir a pasta da extensão*; no navegador, abra a página de extensões, ligue o modo de desenvolvedor e carregue essa pasta.
