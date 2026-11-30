import { describe, expect, it } from 'vitest';

import { normalizarValor, valorParaCampo, valorValido } from '../src/lib/valor';

// Os tres formularios de valor (entrada/saida, correcao e meta) usam a mesma regra.
describe('valor em reais', () => {
  it('aceita o jeito brasileiro com milhar e o ponto decimal', () => {
    expect(normalizarValor('1.234,50')).toBe('1234.50');
    expect(normalizarValor('150,5')).toBe('150.5');
    expect(normalizarValor('1234.50')).toBe('1234.50');
    expect(normalizarValor(' R$ 80,00 ')).toBe('80.00');
  });

  it('recusa zero, negativo, texto e mais de duas casas', () => {
    expect(valorValido('0,00')).toBe(false);
    expect(valorValido('-5')).toBe(false);
    expect(valorValido('abc')).toBe(false);
    expect(valorValido('10,999')).toBe(false);
    expect(valorValido('1.234,50')).toBe(true);
  });

  it('devolve o valor da API para o campo com vírgula e duas casas', () => {
    expect(valorParaCampo('50')).toBe('50,00');
    expect(valorParaCampo('480.75')).toBe('480,75');
  });
});
