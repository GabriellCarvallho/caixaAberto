import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { mesAtual } from '../src/lib/data';
import { PublicTransparencyPage } from '../src/pages/PublicTransparencyPage';
import { stubApi } from './helpers/api';

const TRANSPARENCIA = {
  '/transparency/': {
    body: {
      organization: {
        name: 'Comissão de Formatura',
        description: 'Prestação de contas da comissão.',
      },
      month: '2026-09',
      totals: { entries: '1960.00', exits: '2730.75', balance: '-770.75' },
      accumulatedBalance: '4125.40',
      byCategory: [
        { type: 'ENTRADA', category: 'Mensalidade', total: '1320.00', count: 2 },
        { type: 'SAIDA', category: 'Buffet', total: '2200.00', count: 1 },
      ],
      statement: [
        {
          id: '31',
          date: '2026-09-04',
          type: 'ENTRADA',
          amount: '660.00',
          description: 'Mensalidades da turma A',
          category: { id: '1', name: 'Mensalidade' },
        },
        {
          id: '32',
          date: '2026-09-12',
          type: 'SAIDA',
          amount: '2200.00',
          description: 'Sinal do buffet',
          category: { id: '2', name: 'Buffet' },
        },
      ],
      metas: [
        {
          id: '7',
          descricao: 'Reforma da sede',
          valorAlvo: '1000.00',
          prazo: '2026-12-31',
          valorArrecadado: '300.00',
          percentual: 30,
          situacao: 'EM_ANDAMENTO',
          situacaoDescricao: 'Em andamento',
        },
      ],
      privacy: { personalFieldsHidden: true },
    },
  },
};

function renderizar() {
  return render(
    <MemoryRouter initialEntries={['/transparencia/token-publico?mes=2026-09']}>
      <Routes>
        <Route path="/transparencia/:link" element={<PublicTransparencyPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

// E a unica tela que pessoas de fora abrem, e sem autenticacao.
describe('PublicTransparencyPage', () => {
  it('apresenta a organização e os totais do mês sem exigir sessão', async () => {
    stubApi(TRANSPARENCIA);

    renderizar();

    expect(
      await screen.findByRole('heading', { name: 'Comissão de Formatura' }),
    ).toBeInTheDocument();

    const totais = screen.getByRole('region', { name: /Totais de/ });
    expect(totais).toHaveTextContent(/R\$\s*1\.960,00/);
    expect(totais).toHaveTextContent(/R\$\s*2\.730,75/);
    expect(totais).toHaveTextContent(/-R\$\s*770,75/);
    expect(totais).toHaveTextContent(/Saldo acumulado\s*R\$\s*4\.125,40\s*até o fim de setembro/);
  });

  it('lista os lançamentos do mês com data, descrição, categoria e valor', async () => {
    stubApi(TRANSPARENCIA);

    renderizar();

    const tabela = await screen.findByRole('region', { name: 'Lançamentos do mês' });
    const linhas = within(tabela).getAllByRole('row').slice(1);

    expect(linhas).toHaveLength(2);
    expect(linhas[0]).toHaveTextContent('04/09/2026');
    expect(linhas[0]).toHaveTextContent('Mensalidades da turma A');
    expect(linhas[0]).toHaveTextContent('Mensalidade');
    expect(within(linhas[1]!).getByLabelText(/Saída de R\$\s*2\.200,00/)).toBeInTheDocument();
  });

  it('exibe as metas com valor arrecadado, percentual e situação', async () => {
    stubApi(TRANSPARENCIA);

    renderizar();

    const metas = await screen.findByRole('region', { name: 'Metas de arrecadação' });

    expect(within(metas).getByText('Reforma da sede')).toBeInTheDocument();
    expect(metas).toHaveTextContent('Prazo: 31/12/2026');
    expect(metas).toHaveTextContent(/R\$\s*300,00 de R\$\s*1\.000,00/);
    expect(metas).toHaveTextContent('30%');
    expect(within(metas).getByText('Em andamento')).toBeInTheDocument();
    expect(within(metas).getByRole('progressbar', { name: /Reforma da sede/ })).toHaveValue(30);
  });

  it('não mostra a seção de metas quando a organização não tem metas', async () => {
    stubApi({
      '/transparency/': {
        body: {
          ...TRANSPARENCIA['/transparency/'].body,
          metas: [],
        },
      },
    });

    renderizar();

    await screen.findByText('Comissão de Formatura');

    expect(screen.queryByRole('region', { name: 'Metas de arrecadação' })).not.toBeInTheDocument();
  });

  // Durante o deploy a API antiga ainda responde sem o campo `metas`.
  it('continua de pé quando a resposta não traz o campo metas', async () => {
    const semMetas: Record<string, unknown> = { ...TRANSPARENCIA['/transparency/'].body };
    delete semMetas.metas;
    stubApi({ '/transparency/': { body: semMetas } });

    renderizar();

    await screen.findByText('Comissão de Formatura');

    expect(screen.getByText('Lançamentos do mês')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Metas de arrecadação' })).not.toBeInTheDocument();
  });

  it('limita a barra a 100% quando a meta foi superada', async () => {
    stubApi({
      '/transparency/': {
        body: {
          ...TRANSPARENCIA['/transparency/'].body,
          metas: [
            {
              ...TRANSPARENCIA['/transparency/'].body.metas[0],
              valorArrecadado: '1500.00',
              percentual: 150,
              situacao: 'CONCLUIDA',
              situacaoDescricao: 'Concluída',
            },
          ],
        },
      },
    });

    renderizar();

    const metas = await screen.findByRole('region', { name: 'Metas de arrecadação' });

    expect(metas).toHaveTextContent('150%');
    expect(within(metas).getByRole('progressbar')).toHaveValue(100);
  });

  it('traduz o tipo da categoria em vez de expor o enum', async () => {
    stubApi(TRANSPARENCIA);

    renderizar();

    const tabela = await screen.findByRole('region', { name: 'Movimentações por categoria' });

    expect(within(tabela).getByText('Entrada')).toBeInTheDocument();
    expect(within(tabela).getByText('Saída')).toBeInTheDocument();
    expect(within(tabela).queryByText('ENTRADA')).not.toBeInTheDocument();
    expect(within(tabela).queryByText('SAIDA')).not.toBeInTheDocument();
  });

  it('exibe a nota de privacidade quando a API indica campos ocultos', async () => {
    stubApi(TRANSPARENCIA);

    renderizar();

    expect(await screen.findByText(/Nenhum dado pessoal/)).toHaveTextContent(/LGPD/);
  });

  it('explica o que houve quando o link não está mais ativo', async () => {
    stubApi({
      '/transparency/': {
        status: 404,
        body: { erro: 'Página de transparência não encontrada ou desativada.' },
      },
    });

    renderizar();

    expect(await screen.findByText('Prestação de contas indisponível')).toBeInTheDocument();
    expect(screen.getByText(/link não está mais ativo/)).toBeInTheDocument();
  });

  it('trata mês sem movimentação', async () => {
    stubApi({
      '/transparency/': {
        body: {
          organization: { name: 'Comissão de Formatura', description: 'Prestação de contas.' },
          month: '2025-01',
          totals: { entries: '0', exits: '0', balance: '0' },
          accumulatedBalance: '0',
          byCategory: [],
          statement: [],
          metas: [],
          privacy: { personalFieldsHidden: true },
        },
      },
    });

    renderizar();

    expect(await screen.findByText('Sem movimentações neste mês')).toBeInTheDocument();
  });

  it('troca a competência pelo seletor e leva o mês para a consulta', async () => {
    const usuario = userEvent.setup();
    const api = stubApi(TRANSPARENCIA);

    renderizar();

    await screen.findByText('Comissão de Formatura');

    await usuario.click(screen.getByLabelText('Mês'));
    const painel = screen.getByRole('dialog', { name: 'Escolher competência' });
    await usuario.click(within(painel).getByRole('button', { name: 'jun' }));

    expect(api.chamadasPara('/transparency/').at(-1)?.url).toContain('mes=2026-06');
  });

  // A competencia vem da query string, que qualquer visitante pode editar na barra de
  // enderecos. Antes ela ia crua para a API e a pagina publica abria em erro.
  it('ignora mês inválido na URL e abre no mês corrente', async () => {
    const api = stubApi(TRANSPARENCIA);

    render(
      <MemoryRouter initialEntries={['/transparencia/token-publico?mes=2026-0a']}>
        <Routes>
          <Route path="/transparencia/:link" element={<PublicTransparencyPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByText('Comissão de Formatura');

    expect(api.chamadasPara('/transparency/').at(-1)?.url).toContain(`mes=${mesAtual()}`);
  });
});
