import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { GoalsPage } from '../src/pages/GoalsPage';
import { autenticar, stubApi } from './helpers/api';
import { escolherData } from './helpers/campos';

// O prazo e escolhido no seletor, que anda mes a mes; datas perto de hoje mantem o teste curto.
const HOJE = new Date();
const PRAZO_FUTURO = `${HOJE.getFullYear() + 1}-06-30`;
const MES_PASSADO = new Date(HOJE.getFullYear(), HOJE.getMonth() - 1, 1);
const PRAZO_VENCIDO = `${MES_PASSADO.getFullYear()}-${String(MES_PASSADO.getMonth() + 1).padStart(2, '0')}-01`;

const META_EM_ANDAMENTO = {
  id: '1',
  descricao: 'Festa de formatura',
  valorAlvo: '20000.00',
  prazo: '2999-12-31',
  valorArrecadado: '5000.00',
  percentual: 25,
  situacao: 'EM_ANDAMENTO',
  situacaoDescricao: 'Em andamento',
};

const META_ENCERRADA = {
  id: '2',
  descricao: 'Camisetas',
  valorAlvo: '1500.00',
  prazo: '2020-01-31',
  valorArrecadado: '300.00',
  percentual: 20,
  situacao: 'PRAZO_ENCERRADO',
  situacaoDescricao: 'Prazo encerrado',
};

function stubMetas(dados: unknown[] = [META_EM_ANDAMENTO, META_ENCERRADA]) {
  return stubApi({ '/metas': { body: { dados } } });
}

// US25 e US26: cadastro e alteracao de metas pela tesouraria.
describe('GoalsPage', () => {
  it('lista as metas com valor arrecadado, percentual e situação', async () => {
    autenticar('CONSULTOR');
    stubMetas();

    render(<GoalsPage />);

    const meta = (await screen.findByRole('heading', { name: 'Festa de formatura' })).closest(
      'article',
    )!;
    expect(within(meta).getByText('Em andamento')).toBeInTheDocument();
    expect(within(meta).getByText('25%')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Cadastrar meta' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Excluir' })).not.toBeInTheDocument();
  });

  it('cadastra uma meta com o valor normalizado', async () => {
    autenticar('TESOUREIRO');
    stubMetas([]);
    const usuario = userEvent.setup();

    render(<GoalsPage />);

    await usuario.type(await screen.findByLabelText('Descrição'), 'Viagem');
    await usuario.type(screen.getByLabelText('Valor-alvo (R$)'), '1.234,50');
    await escolherData(usuario, 'Prazo', PRAZO_FUTURO);

    // O stub responde por trecho de URL: o POST e o GET que recarrega a lista caem na mesma rota.
    const api = stubApi({
      '/metas': {
        status: 201,
        body: {
          id: '3',
          descricao: 'Viagem',
          valorAlvo: '1234.50',
          prazo: PRAZO_FUTURO,
          dados: [],
        },
      },
    });
    await usuario.click(screen.getByRole('button', { name: 'Cadastrar' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Meta "Viagem" cadastrada.');
    const envio = api.chamadas.find((chamada) => chamada.method === 'POST')!;
    expect(envio.body).toEqual({ descricao: 'Viagem', valorAlvo: '1234.50', prazo: PRAZO_FUTURO });
  });

  it('recusa no cadastro um prazo que já passou', async () => {
    autenticar('TESOUREIRO');
    const api = stubMetas([]);
    const usuario = userEvent.setup();

    render(<GoalsPage />);

    await usuario.type(await screen.findByLabelText('Descrição'), 'Viagem');
    await usuario.type(screen.getByLabelText('Valor-alvo (R$)'), '100');
    await escolherData(usuario, 'Prazo', PRAZO_VENCIDO);
    await usuario.click(screen.getByRole('button', { name: 'Cadastrar' }));

    expect(
      await screen.findByText('O prazo deve ser hoje ou uma data futura.'),
    ).toBeInTheDocument();
    expect(api.chamadas.filter((chamada) => chamada.method === 'POST')).toHaveLength(0);
  });

  it('altera só a descrição de uma meta com prazo encerrado', async () => {
    autenticar('TESOUREIRO');
    stubMetas();
    const usuario = userEvent.setup();

    render(<GoalsPage />);

    const meta = (await screen.findByRole('heading', { name: 'Camisetas' })).closest('article')!;
    await usuario.click(within(meta).getByRole('button', { name: 'Editar' }));

    const api = stubApi({
      '/metas/2': {
        body: {
          id: '2',
          descricao: 'Camisetas da turma',
          valorAlvo: '1500.00',
          prazo: '2020-01-31',
        },
      },
      '/metas': { body: { dados: [{ ...META_ENCERRADA, descricao: 'Camisetas da turma' }] } },
    });

    const descricao = screen.getByLabelText('Descrição');
    await usuario.clear(descricao);
    await usuario.type(descricao, 'Camisetas da turma');
    await usuario.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Meta "Camisetas da turma" atualizada.',
    );
    const envio = api.chamadas.find((chamada) => chamada.method === 'PUT')!;
    expect(envio.url).toContain('/metas/2');
    expect(envio.body).toEqual({ descricao: 'Camisetas da turma' });
  });

  it('não chama a API quando a edição não muda nada', async () => {
    autenticar('TESOUREIRO');
    const api = stubMetas();
    const usuario = userEvent.setup();

    render(<GoalsPage />);

    const meta = (await screen.findByRole('heading', { name: 'Festa de formatura' })).closest(
      'article',
    )!;
    await usuario.click(within(meta).getByRole('button', { name: 'Editar' }));
    await usuario.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Nenhuma alteração para salvar.');
    expect(api.chamadas.filter((chamada) => chamada.method === 'PUT')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Cadastrar' })).toBeInTheDocument();
  });
  // Meta cadastrada por engano: excluir passa por confirmacao e tira a meta da tela.
  it('exclui uma meta depois da confirmação', async () => {
    autenticar();
    stubMetas();
    const usuario = userEvent.setup();

    render(<GoalsPage />);

    const meta = (await screen.findByRole('heading', { name: 'Camisetas' })).closest('article')!;
    await usuario.click(within(meta).getByRole('button', { name: 'Excluir' }));

    const confirmacao = screen.getByRole('group', { name: 'Excluir a meta Camisetas?' });
    expect(confirmacao).toHaveTextContent('Os lançamentos não mudam');

    const api = stubApi({ '/metas/2': { status: 204 } });
    await usuario.click(within(confirmacao).getByRole('button', { name: 'Excluir' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Meta "Camisetas" excluída.');
    expect(api.chamadasPara('/metas/2')[0]!.method).toBe('DELETE');
    expect(screen.queryByRole('heading', { name: 'Camisetas' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Festa de formatura' })).toBeInTheDocument();
  });

  it('não exclui quando a confirmação é cancelada', async () => {
    autenticar();
    const api = stubMetas();
    const usuario = userEvent.setup();

    render(<GoalsPage />);

    const meta = (await screen.findByRole('heading', { name: 'Camisetas' })).closest('article')!;
    await usuario.click(within(meta).getByRole('button', { name: 'Excluir' }));
    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(api.chamadas.filter((chamada) => chamada.method === 'DELETE')).toHaveLength(0);
    expect(screen.getByRole('heading', { name: 'Camisetas' })).toBeInTheDocument();
  });

  it('mantém a meta e avisa quando a exclusão falha', async () => {
    autenticar();
    stubMetas();
    const usuario = userEvent.setup();

    render(<GoalsPage />);

    const meta = (await screen.findByRole('heading', { name: 'Camisetas' })).closest('article')!;
    await usuario.click(within(meta).getByRole('button', { name: 'Excluir' }));

    stubApi({ '/metas/2': { status: 404, body: { erro: 'Meta não encontrada' } } });
    await usuario.click(
      within(screen.getByRole('group', { name: /Excluir a meta/ })).getByRole('button', {
        name: 'Excluir',
      }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Meta não encontrada');
    expect(screen.getByRole('heading', { name: 'Camisetas' })).toBeInTheDocument();
  });
});
