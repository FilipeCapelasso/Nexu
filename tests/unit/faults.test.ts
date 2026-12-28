import { describe, expect, it } from 'vitest';
import { readable } from '../../src/core/queue';
describe('mensagens de falha', () => {
  it('defeito interno não vira texto técnico na tela', () => {
    expect(readable(new Error("Cannot find module './src/koffi/index.cjs'\nRequire stack:\n- C:\\x"))).toBe('Uma peça interna do Nexus falhou. O detalhe ficou no registro.');
    expect(readable(new TypeError('x is not a function'))).toMatch(/peça interna/);
  });
  it('recusa explicada continua como está', () => { expect(readable(new Error('A pasta não está liberada.'))).toBe('A pasta não está liberada.'); });
});
