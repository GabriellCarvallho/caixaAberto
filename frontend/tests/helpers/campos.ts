import { screen, within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';

type Usuario = ReturnType<typeof userEvent.setup>;

// Data e competencia deixaram de ser campo digitavel, entao o teste faz o gesto do
// usuario: abre o painel e escolhe. Devolve o valor em YYYY-MM-DD, que e o que sai
// para a API, para que a assercao nao precise repetir a data de hoje.
export async function escolherDia(
  usuario: Usuario,
  rotulo: RegExp | string,
  dia: number,
): Promise<string> {
  const campo = screen.getByLabelText(rotulo);

  await usuario.click(campo);

  const painel = screen.getByRole('dialog');

  await usuario.click(within(painel).getByRole('button', { name: new RegExp(`^${dia} de `) }));

  const [diaEscolhido, mes, ano] = campo.textContent!.trim().split('/');

  return `${ano}-${mes}-${diaEscolhido}`;
}

// Escolhe uma data qualquer (YYYY-MM-DD) no seletor: abre o painel no mes que ele mostra (o da data
// atual do campo, ou o de hoje) e anda mes a mes ate o mes pedido.
export async function escolherData(
  usuario: Usuario,
  rotulo: RegExp | string,
  dataISO: string,
): Promise<void> {
  const campo = screen.getByLabelText(rotulo);
  const texto = campo.textContent!.trim();
  const inicio = /^\d{2}\/\d{2}\/\d{4}$/.test(texto)
    ? `${texto.slice(6)}-${texto.slice(3, 5)}`
    : new Date().toLocaleDateString('sv-SE').slice(0, 7);
  const [anoAlvo, mesAlvo, diaAlvo] = dataISO.split('-').map(Number) as [number, number, number];
  const [anoInicio, mesInicio] = inicio.split('-').map(Number) as [number, number];
  const passos = (anoAlvo - anoInicio) * 12 + (mesAlvo - mesInicio);

  await usuario.click(campo);
  const painel = screen.getByRole('dialog');
  const botao = passos > 0 ? 'Próximo mês' : 'Mês anterior';

  for (let i = 0; i < Math.abs(passos); i++) {
    await usuario.click(within(painel).getByRole('button', { name: botao }));
  }

  await usuario.click(within(painel).getByRole('button', { name: new RegExp(`^${diaAlvo} de `) }));
}
