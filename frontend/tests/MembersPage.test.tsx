import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { MembersPage } from '../src/pages/MembersPage';
import { autenticar, stubApi } from './helpers/api';

const ORGANIZACOES_DO_USUARIO = {
  dados: [
    {
      vinculoId: '15',
      papel: 'TESOUREIRO',
      dataVinculo: '2026-10-14',
      organizacao: { id: '2' },
    },
  ],
};

const MEMBROS = {
  dados: [
    {
      id: '12',
      usuario: { id: '5', nome: 'Maria', email: 'maria@grupo.org', ativo: true },
      papel: 'CONSULTOR',
      dataVinculo: '2026-09-24',
      ativo: true,
    },
  ],
};

// Maria com a conta ativa e Bruno com a conta inativa: a busca e a situação precisam dos dois.
const DOIS_MEMBROS = {
  dados: [
    MEMBROS.dados[0],
    {
      id: '13',
      usuario: { id: '6', nome: 'Bruno', email: 'bruno@grupo.org', ativo: false },
      papel: 'CONSULTOR',
      dataVinculo: '2026-10-01',
      ativo: true,
    },
  ],
};

// A tela tem o link para cadastrar usuario (US03), entao precisa de um router em volta.
function renderizar() {
  return render(
    <MemoryRouter>
      <MembersPage />
    </MemoryRouter>,
  );
}

// US12: consultar membros ativos e papeis.
describe('MembersPage', () => {
  it('lista os membros ativos da organização com papel e data do vínculo (US12)', async () => {
    autenticar();
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: MEMBROS },
    });

    renderizar();

    const tabela = await screen.findByRole('region', { name: 'Membros da organização' });
    expect(within(tabela).getByText('Maria')).toBeInTheDocument();
    expect(within(tabela).getByText('maria@grupo.org')).toBeInTheDocument();
    expect(within(tabela).getByText('24/09/2026')).toBeInTheDocument();
  });

  it('mostra estado vazio quando a organização não tem membros', async () => {
    autenticar();
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: { dados: [] } },
    });

    renderizar();

    expect(await screen.findByText('Nenhum membro vinculado')).toBeInTheDocument();
  });

  it('avisa quando a leitura dos membros falha', async () => {
    autenticar();
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { status: 500, body: { erro: 'Erro interno do servidor' } },
    });

    renderizar();

    expect(await screen.findByRole('alert')).toHaveTextContent('Erro interno do servidor');
  });

  it('esconde o vínculo de membro e a troca de papel para CONSULTOR', async () => {
    autenticar('CONSULTOR');
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: MEMBROS },
    });

    renderizar();

    await screen.findByText('Maria');

    expect(screen.queryByLabelText('E-mail do usuário')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Papel de Maria')).not.toBeInTheDocument();
    expect(screen.getByText('Consultor')).toBeInTheDocument();
  });

  it('vincula um usuário pelo e-mail e exibe o novo membro (US09)', async () => {
    autenticar();
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: MEMBROS },
    });
    const usuario = userEvent.setup();

    renderizar();

    await screen.findByText('Maria');

    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': {
        body: {
          id: '13',
          usuario: { id: '6', nome: 'Bruno', email: 'bruno@grupo.org' },
          papel: 'CONSULTOR',
          dataVinculo: '2026-10-16',
          ativo: true,
        },
      },
    });

    await usuario.type(screen.getByLabelText('E-mail do usuário'), 'bruno@grupo.org');
    await usuario.click(screen.getByRole('button', { name: 'Vincular' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Bruno agora faz parte da organização.',
    );
    expect(screen.getByText('bruno@grupo.org')).toBeInTheDocument();
  });

  it('avisa quando o e-mail já pertence a um membro ativo', async () => {
    autenticar();
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: MEMBROS },
    });
    const usuario = userEvent.setup();

    renderizar();

    await screen.findByText('Maria');

    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': {
        status: 409,
        body: { erro: 'Usuário já é membro ativo da organização' },
      },
    });

    await usuario.type(screen.getByLabelText('E-mail do usuário'), 'maria@grupo.org');
    await usuario.click(screen.getByRole('button', { name: 'Vincular' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Usuário já é membro ativo da organização',
    );
  });

  it('altera o papel do membro selecionado (US10)', async () => {
    autenticar();
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: MEMBROS },
    });
    const usuario = userEvent.setup();

    renderizar();

    await screen.findByText('Maria');

    const api = stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/membros/12/papel': {
        body: {
          id: '12',
          usuario: { id: '5', nome: 'Maria', email: 'maria@grupo.org' },
          papel: 'TESOUREIRO',
          dataVinculo: '2026-09-24',
          ativo: true,
        },
      },
    });

    await usuario.selectOptions(screen.getByLabelText('Papel de Maria'), 'TESOUREIRO');

    // A troca so vai para a API depois da confirmacao, que diz o que o novo papel permite.
    expect(api.chamadasPara('/membros/12/papel')).toHaveLength(0);
    expect(screen.getByRole('group', { name: 'Tornar Maria tesoureiro?' })).toHaveTextContent(
      'administra membros',
    );

    await usuario.click(screen.getByRole('button', { name: 'Tornar tesoureiro' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Papel de Maria alterado para Tesoureiro.',
    );
    expect(api.chamadasPara('/membros/12/papel')[0]!.method).toBe('PUT');
    expect(api.chamadasPara('/membros/12/papel')[0]!.body).toEqual({ papel: 'TESOUREIRO' });
  });

  it('desfaz a escolha do papel quando a confirmação é cancelada (US10)', async () => {
    autenticar();
    const api = stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: MEMBROS },
    });
    const usuario = userEvent.setup();

    renderizar();

    const papel = await screen.findByLabelText('Papel de Maria');
    await usuario.selectOptions(papel, 'TESOUREIRO');
    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(papel).toHaveValue('CONSULTOR');
    expect(api.chamadasPara('/membros/12/papel')).toHaveLength(0);
  });

  it('mostra o próprio papel sem a troca, que é feita por outro tesoureiro', async () => {
    autenticar();
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': {
        body: {
          dados: [
            {
              id: '15',
              usuario: { id: '1', nome: 'Ana', email: 'ana@grupo.org' },
              papel: 'TESOUREIRO',
              dataVinculo: '2026-01-01',
              ativo: true,
            },
            ...MEMBROS.dados,
          ],
        },
      },
    });

    renderizar();

    const linhaDaAna = (await screen.findByText('Ana')).closest('tr')!;
    expect(within(linhaDaAna).getByText('(você)')).toBeInTheDocument();
    expect(within(linhaDaAna).getByText('Tesoureiro')).toBeInTheDocument();
    expect(screen.queryByLabelText('Papel de Ana')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Papel de Maria')).toBeInTheDocument();
  });

  it('avisa quando tenta rebaixar o último tesoureiro', async () => {
    autenticar();
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: MEMBROS },
    });
    const usuario = userEvent.setup();

    renderizar();

    await screen.findByText('Maria');

    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/membros/12/papel': {
        status: 409,
        body: { erro: 'Não é possível rebaixar o último tesoureiro ativo' },
      },
    });

    await usuario.selectOptions(screen.getByLabelText('Papel de Maria'), 'TESOUREIRO');
    await usuario.click(screen.getByRole('button', { name: 'Tornar tesoureiro' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não é possível rebaixar o último tesoureiro ativo',
    );
  });

  // US05: a conta inativada continua vinculada, entao a linha fica na lista marcada como inativa.
  it('inativa a conta após a confirmação e mantém o membro marcado como inativo', async () => {
    autenticar();
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: MEMBROS },
    });
    const usuario = userEvent.setup();

    renderizar();

    await screen.findByText('Maria');

    const api = stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/users/5': { body: { id: '5', active: false } },
    });

    await usuario.click(screen.getByRole('button', { name: 'Inativar conta' }));
    expect(screen.getByRole('group', { name: 'Inativar a conta de Maria?' })).toHaveTextContent(
      'deixa de entrar no Caixa Aberto',
    );
    await usuario.click(screen.getByRole('button', { name: 'Inativar conta' }));

    expect(await screen.findByRole('status')).toHaveTextContent('A conta de Maria foi inativada.');
    expect(api.chamadasPara('/users/5')[0]!.method).toBe('DELETE');
    expect(screen.getByText('Maria')).toBeInTheDocument();
    expect(screen.getByText('(conta inativa)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Inativar conta' })).not.toBeInTheDocument();
  });

  it('não inativa quando a confirmação é cancelada', async () => {
    autenticar();
    const api = stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: MEMBROS },
    });
    const usuario = userEvent.setup();

    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Inativar conta' }));
    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(api.chamadasPara('/users/5')).toHaveLength(0);
    expect(screen.queryByText('(conta inativa)')).not.toBeInTheDocument();
  });

  it('mostra a conta já inativa sem a ação de inativar', async () => {
    autenticar();
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': {
        body: {
          dados: [{ ...MEMBROS.dados[0], usuario: { ...MEMBROS.dados[0]!.usuario, ativo: false } }],
        },
      },
    });

    renderizar();

    expect(await screen.findByText('(conta inativa)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Inativar conta' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Editar' })).toBeInTheDocument();
  });

  // US06: listar e buscar usuários.
  it('mostra a situação ativa ou inativa de cada membro (US06)', async () => {
    autenticar();
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: DOIS_MEMBROS },
    });

    renderizar();

    const linhaDaMaria = (await screen.findByText('Maria')).closest('tr')!;
    const linhaDoBruno = screen.getByText('Bruno').closest('tr')!;

    expect(within(linhaDaMaria).getByText('Ativa')).toBeInTheDocument();
    expect(within(linhaDoBruno).getByText('Inativa')).toBeInTheDocument();
  });

  it('busca por nome ou e-mail e mostra só quem combina (US06)', async () => {
    autenticar();
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: DOIS_MEMBROS },
    });
    const usuario = userEvent.setup();

    renderizar();

    await screen.findByText('Maria');

    const api = stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/users?busca=': {
        body: [{ id: '5', name: 'Maria', email: 'maria@grupo.org', active: true }],
      },
    });

    await usuario.type(screen.getByLabelText('Nome ou e-mail'), 'maria');

    await waitFor(() => expect(screen.queryByText('Bruno')).not.toBeInTheDocument());
    expect(screen.getByText('Maria')).toBeInTheDocument();
    expect(api.chamadasPara('/users?busca=')).toHaveLength(1);
    expect(api.chamadasPara('/users?busca=')[0]!.url).toContain('busca=maria');
  });

  it('avisa quando nenhum membro combina com a busca (US06)', async () => {
    autenticar();
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: DOIS_MEMBROS },
    });
    const usuario = userEvent.setup();

    renderizar();

    await screen.findByText('Maria');

    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/users?busca=': { body: [] },
    });

    await usuario.type(screen.getByLabelText('Nome ou e-mail'), 'zzz');

    expect(await screen.findByText('Nenhum membro encontrado')).toBeInTheDocument();
    expect(screen.queryByText('Maria')).not.toBeInTheDocument();
    expect(screen.queryByText('Bruno')).not.toBeInTheDocument();
  });

  it('limpa a busca e volta à lista completa (US06)', async () => {
    autenticar();
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: DOIS_MEMBROS },
    });
    const usuario = userEvent.setup();

    renderizar();

    await screen.findByText('Maria');

    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/users?busca=': {
        body: [{ id: '5', name: 'Maria', email: 'maria@grupo.org', active: true }],
      },
    });

    await usuario.type(screen.getByLabelText('Nome ou e-mail'), 'maria');
    await waitFor(() => expect(screen.queryByText('Bruno')).not.toBeInTheDocument());

    await usuario.click(screen.getByRole('button', { name: 'Limpar' }));

    expect(screen.getByText('Bruno')).toBeInTheDocument();
    expect(screen.getByText('Maria')).toBeInTheDocument();
    expect(screen.getByLabelText('Nome ou e-mail')).toHaveValue('');
  });

  it('mantém a lista e avisa quando a busca falha (US06)', async () => {
    autenticar();
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: DOIS_MEMBROS },
    });
    const usuario = userEvent.setup();

    renderizar();

    await screen.findByText('Maria');

    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/users?busca=': { status: 500, body: { erro: 'Erro ao buscar usuários' } },
    });

    await usuario.type(screen.getByLabelText('Nome ou e-mail'), 'ma');

    expect(await screen.findByRole('alert')).toHaveTextContent('Erro ao buscar usuários');
    expect(screen.getByText('Maria')).toBeInTheDocument();
    expect(screen.getByText('Bruno')).toBeInTheDocument();
  });

  it('esconde a busca para CONSULTOR (US06)', async () => {
    autenticar('CONSULTOR');
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: DOIS_MEMBROS },
    });

    renderizar();

    await screen.findByText('Maria');

    expect(screen.queryByLabelText('Nome ou e-mail')).not.toBeInTheDocument();
  });

  // US11: desvincular membro da organização.
  it('desvincula o membro após a confirmação e o remove da lista (US11)', async () => {
    autenticar();
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: MEMBROS },
    });
    const usuario = userEvent.setup();

    renderizar();

    await screen.findByText('Maria');

    const api = stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/membros/12': { body: { ...MEMBROS.dados[0], ativo: false } },
    });

    await usuario.click(screen.getByRole('button', { name: 'Desvincular' }));
    expect(
      screen.getByRole('group', { name: 'Desvincular Maria desta organização?' }),
    ).toHaveTextContent('só a esta organização');
    await usuario.click(screen.getByRole('button', { name: 'Desvincular' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Maria não faz mais parte da organização.',
    );
    expect(api.chamadasPara('/membros/12')[0]!.method).toBe('DELETE');
    expect(screen.queryByText('maria@grupo.org')).not.toBeInTheDocument();
  });

  it('não desvincula quando a confirmação é cancelada (US11)', async () => {
    autenticar();
    const api = stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: MEMBROS },
    });
    const usuario = userEvent.setup();

    renderizar();

    const desvincular = await screen.findByRole('button', { name: 'Desvincular' });
    // Os dois botoes lado a lado nao tem o mesmo peso: so inativar a conta e vermelho.
    expect(desvincular).toHaveAttribute('data-variante', 'secundario');
    expect(screen.getByRole('button', { name: 'Inativar conta' })).toHaveAttribute(
      'data-variante',
      'perigo',
    );

    await usuario.click(desvincular);
    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(api.chamadasPara('/membros/12')).toHaveLength(0);
    expect(screen.getByText('maria@grupo.org')).toBeInTheDocument();
  });

  it('mantém o membro na lista e avisa quando a API recusa o desvínculo (US11)', async () => {
    autenticar();
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: MEMBROS },
    });
    const usuario = userEvent.setup();

    renderizar();

    await screen.findByText('Maria');

    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/membros/12': { status: 404, body: { erro: 'Membro ativo não encontrado na organização' } },
    });

    await usuario.click(screen.getByRole('button', { name: 'Desvincular' }));
    await usuario.click(screen.getByRole('button', { name: 'Desvincular' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Membro ativo não encontrado na organização',
    );
    expect(screen.getByText('maria@grupo.org')).toBeInTheDocument();
  });

  it('não oferece desvincular na própria linha (US11)', async () => {
    autenticar();
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': {
        body: {
          dados: [
            {
              id: '15',
              usuario: { id: '1', nome: 'Ana', email: 'ana@grupo.org', ativo: true },
              papel: 'TESOUREIRO',
              dataVinculo: '2026-01-01',
              ativo: true,
            },
            ...MEMBROS.dados,
          ],
        },
      },
    });

    renderizar();

    const linhaDaAna = (await screen.findByText('Ana')).closest('tr')!;
    const linhaDaMaria = screen.getByText('Maria').closest('tr')!;

    expect(within(linhaDaAna).queryByRole('button', { name: 'Desvincular' })).toBeNull();
    expect(within(linhaDaMaria).getByRole('button', { name: 'Desvincular' })).toBeInTheDocument();
  });

  it('esconde a ação de desvincular para CONSULTOR (US11)', async () => {
    autenticar('CONSULTOR');
    stubApi({
      '/users/me/organizacoes': { body: ORGANIZACOES_DO_USUARIO },
      '/organizacoes/2/membros': { body: MEMBROS },
    });

    renderizar();

    await screen.findByText('Maria');

    expect(screen.queryByRole('button', { name: 'Desvincular' })).not.toBeInTheDocument();
  });
});
