import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { EMAIL_CONTATO } from '../src/lib/contato';
import { AccessRequestPage } from '../src/pages/AccessRequestPage';
import { stubApi } from './helpers/api';

function renderizar() {
  return render(
    <MemoryRouter>
      <AccessRequestPage />
    </MemoryRouter>,
  );
}

async function preencher(usuario: ReturnType<typeof userEvent.setup>) {
  await usuario.type(screen.getByLabelText('Seu nome'), 'Joana Lima');
  await usuario.type(screen.getByLabelText('Seu e-mail'), 'joana@exemplo.com');
  await usuario.type(screen.getByLabelText('Nome da organização'), 'Centro Acadêmico de TSI');
  await usuario.type(
    screen.getByLabelText('Por que o grupo quer usar o Caixa Aberto?'),
    'Queremos mostrar aos alunos como o dinheiro das festas é usado.',
  );
}

// Sem cadastro publico, quem quer usar com um grupo novo pede acesso a equipe.
describe('AccessRequestPage', () => {
  it('envia o pedido e troca o formulário pela confirmação', async () => {
    const api = stubApi({
      '/solicitacoes-acesso': {
        status: 202,
        body: { mensagem: 'Pedido enviado. Vamos responder no e-mail que você informou.' },
      },
    });
    const usuario = userEvent.setup();
    renderizar();

    await preencher(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Enviar pedido' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Pedido enviado. Vamos responder no e-mail que você informou.',
    );
    expect(screen.getByRole('status')).toHaveTextContent('joana@exemplo.com');
    expect(screen.queryByRole('button', { name: 'Enviar pedido' })).not.toBeInTheDocument();
    expect(api.chamadasPara('/solicitacoes-acesso')[0]!.body).toEqual({
      nome: 'Joana Lima',
      email: 'joana@exemplo.com',
      organizacao: 'Centro Acadêmico de TSI',
      mensagem: 'Queremos mostrar aos alunos como o dinheiro das festas é usado.',
    });
  });

  it('diz o que falta sem chamar a API', async () => {
    const api = stubApi({});
    const usuario = userEvent.setup();
    renderizar();

    await usuario.type(
      screen.getByLabelText('Por que o grupo quer usar o Caixa Aberto?'),
      'Quero.',
    );
    await usuario.click(screen.getByRole('button', { name: 'Enviar pedido' }));

    expect(screen.getByText('Informe o seu nome.')).toBeInTheDocument();
    expect(screen.getByText('Informe um e-mail válido.')).toBeInTheDocument();
    expect(screen.getByText('Informe o nome da organização.')).toBeInTheDocument();
    expect(screen.getByText(/pelo menos 20 caracteres/)).toBeInTheDocument();
    expect(api.chamadasPara('/solicitacoes-acesso')).toHaveLength(0);
  });

  it('avisa quando o envio falha e oferece o e-mail como alternativa', async () => {
    stubApi({
      '/solicitacoes-acesso': {
        status: 503,
        body: { erro: 'Não foi possível enviar o pedido agora. Tente de novo em alguns minutos.' },
      },
    });
    const usuario = userEvent.setup();
    renderizar();

    await preencher(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Enviar pedido' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Tente de novo em alguns minutos.');
    expect(screen.getByRole('link', { name: EMAIL_CONTATO })).toHaveAttribute(
      'href',
      expect.stringMatching(/^mailto:/),
    );
    expect(screen.getByLabelText('Seu nome')).toHaveValue('Joana Lima');
  });

  it('volta para a entrada pelo Cancelar', () => {
    stubApi({});
    renderizar();

    expect(screen.getByRole('link', { name: 'Cancelar' })).toHaveAttribute('href', '/login');
  });
});
