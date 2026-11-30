// Campos de valor em reais aceitam o jeito brasileiro de escrever ("1.234,50") e tambem o ponto
// decimal ("1234.50"). Para a API o valor sai sempre com ponto e sem separador de milhar.

const FORMATO_API = /^\d+(\.\d{1,2})?$/;

// Exemplo exibido em todo campo de valor, no formato que a pessoa digita.
export const EXEMPLO_VALOR = '0,00';

export function normalizarValor(texto: string): string {
  const limpo = texto.replace(/\s|R\$/g, '');

  // Com virgula, ela e o decimal e os pontos sao milhar. Sem virgula, o ponto e o decimal.
  return limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo;
}

export function valorValido(texto: string): boolean {
  const valor = normalizarValor(texto);

  return FORMATO_API.test(valor) && Number(valor) > 0;
}

// Valor vindo da API ("50" ou "50.00") volta para o campo como a pessoa escreveria: "50,00".
export function valorParaCampo(valor: string): string {
  const numero = Number(valor);

  return Number.isFinite(numero) ? numero.toFixed(2).replace('.', ',') : valor;
}
