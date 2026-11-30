import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { lembrarBuscaDaListagem } from '../src/lib/listagemLancamentos';
import { NewInflowPage } from '../src/pages/NewInflowPage';
import { NewOutflowPage } from '../src/pages/NewOutflowPage';
import { autenticar, stubApi } from './helpers/api';

const CATEGORIAS = { '/categorias': { body: { dados: [{ id: '1', nome: 'Mensalidade' }] } } };

describe('telas de registro de lançamento', () => {
  it('a tela de entrada usa o rótulo de origem', async () => {
    autenticar();
    stubApi(CATEGORIAS);

    render(
      <MemoryRouter>
        <NewInflowPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Registrar entrada' })).toBeInTheDocument();
    expect(await screen.findByLabelText(/Origem/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Destinatário/)).not.toBeInTheDocument();
  });

  it('a tela de saída usa o rótulo de destinatário', async () => {
    autenticar();
    stubApi(CATEGORIAS);

    render(
      <MemoryRouter>
        <NewOutflowPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Registrar saída' })).toBeInTheDocument();
    expect(await screen.findByLabelText(/Destinatário/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Origem/)).not.toBeInTheDocument();
  });

  // O formulario tinha um h2 que repetia o titulo da pagina; virou nome acessivel.
  it('o formulário tem nome acessível sem duplicar o título da página', async () => {
    autenticar();
    stubApi(CATEGORIAS);

    render(
      <MemoryRouter>
        <NewInflowPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('form', { name: 'Registrar entrada financeira' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading')).toHaveLength(1);
  });

  // A volta fica no Cancelar ao lado do Salvar e leva ao recorte que estava aberto na listagem.
  it('o Cancelar volta para a listagem no recorte em que ela estava', () => {
    autenticar();
    stubApi(CATEGORIAS);
    lembrarBuscaDaListagem('dataInicio=2026-11-01&dataFim=2026-11-30&pagina=2');

    render(
      <MemoryRouter>
        <NewOutflowPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Cancelar' })).toHaveAttribute(
      'href',
      '/lancamentos?dataInicio=2026-11-01&dataFim=2026-11-30&pagina=2',
    );
    expect(screen.queryByRole('link', { name: /Registrar outra/ })).not.toBeInTheDocument();
  });

  // O formulario se limpa sozinho para o proximo registro; a mensagem leva ao que foi salvo.
  it('depois de salvar oferece o lançamento criado', async () => {
    autenticar();
    stubApi({
      ...CATEGORIAS,
      '/transactions': { status: 201, body: { id: '42', type: 'ENTRADA' } },
    });
    const usuario = userEvent.setup();

    render(
      <MemoryRouter>
        <NewInflowPage />
      </MemoryRouter>,
    );

    await screen.findByRole('option', { name: /Mensalidade/ });
    await usuario.selectOptions(screen.getByLabelText(/Categoria/), '1');
    await usuario.type(screen.getByLabelText(/Valor/), '80,00');
    await usuario.type(screen.getByLabelText(/Descrição/), 'Mensalidade');
    await usuario.click(screen.getByRole('button', { name: 'Salvar lançamento' }));

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('Entrada registrada com sucesso.');
    expect(within(status).getByRole('link', { name: 'Ver lançamento' })).toHaveAttribute(
      'href',
      '/lancamentos/42',
    );
  });
});
