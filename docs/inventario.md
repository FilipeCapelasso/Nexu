# Ferramentas e licenças

Versões fixas em `package.json` e `package-lock.json`. Custo de todas: zero. O `npm audit` de 28/12/2026 apontou 0 vulnerabilidades conhecidas.

## Vão dentro do aplicativo

| Componente | Versão | Licença | Para quê |
|---|---|---|---|
| Electron (Chromium, Node, SQLite) | 45.8.2 | MIT, com avisos em `LICENSES.chromium.html` | Janelas e banco local |
| React e React DOM | 19.3.1 | MIT | Painel |
| Three.js | 0.188.0 | MIT | Avatar 3D |
| koffi | 3.5.1 | MIT | Listar e focar janelas do Windows |
| sherpa-onnx | 2.0.4 | Apache-2.0 | Transcrição local |
| Silero VAD | modelo de 0,6 MB | MIT | Perceber quando há fala |
| electron-updater | 6.8.11 | MIT | Atualização automática |
| zod | 4.6.7 | MIT | Validação |
| unbzip2-stream | 1.4.3 | MIT | Extrair o módulo de voz |
| Bricolage Grotesque | 6.0.1 | OFL-1.1 | Títulos |
| Atkinson Hyperlegible Next | 6.0.0 | OFL-1.1 | Textos |

Os textos completos das licenças vão junto do aplicativo, em `resources\LICENCAS-TERCEIROS.txt`.

O avatar, o ícone e as cores são originais, desenhados por código em `src/renderer/avatar/`. Nenhuma marca da Anthropic é usada.

## Baixado só se você pedir

| Componente | Origem | Tamanho | Conferência |
|---|---|---|---|
| Whisper base, conversão sherpa-onnx | Publicações oficiais em `github.com/k2-fsa/sherpa-onnx` | 208 MB | SHA-256 fixo no código |

## Instalados por você

| Componente | Identificador no winget | Editor conferido |
|---|---|---|
| Claude Code | `Anthropic.ClaudeCode` | Anthropic PBC |
| Node.js LTS (só para compilar) | `OpenJS.NodeJS.LTS` | Node.js Foundation |

## Só para compilar e testar

TypeScript 7.1.2 (Apache-2.0), Vite 8.4.6, esbuild 0.28.2, electron-builder 26.18.0 e Vitest 5.1.2 (MIT), Playwright 1.66.1 (Apache-2.0).
