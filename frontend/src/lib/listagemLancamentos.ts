// O recorte da listagem de lancamentos (periodo, tipo, categoria, responsavel e pagina) vive na
// URL. Quem abre um lancamento, corrige e volta passa por telas que nao conhecem esse recorte, entao
// o ultimo endereco da listagem fica guardado na aba para o "Voltar para a listagem" reabrir o
// mesmo ponto, em vez do mes corrente.
const CHAVE = 'caixaAberto.listagemLancamentos';

export function lembrarBuscaDaListagem(busca: string): void {
  try {
    sessionStorage.setItem(CHAVE, busca);
  } catch {
    // Sem sessionStorage (modo privado restrito), o voltar so abre a listagem padrao.
  }
}

function buscaGuardada(): string {
  try {
    return sessionStorage.getItem(CHAVE) ?? '';
  } catch {
    return '';
  }
}

export function caminhoDaListagem(): string {
  const busca = buscaGuardada();

  return busca ? `/lancamentos?${busca}` : '/lancamentos';
}
