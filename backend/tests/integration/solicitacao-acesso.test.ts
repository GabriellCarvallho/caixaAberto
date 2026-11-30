import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../../src/app.js';
import {
  accessRequestNotifier,
  type AccessRequest,
} from '../../src/notifications/accessRequestNotifier.js';
import { resetAccessRequestLimit } from '../../src/services/accessRequestService.js';

const PEDIDO = {
  nome: '  Joana Lima ',
  email: 'joana@exemplo.com',
  organizacao: 'Centro Acadêmico de TSI',
  mensagem: 'Queremos mostrar aos alunos como o dinheiro das festas é usado.',
};

function capturarPedidos() {
  const enviados: AccessRequest[] = [];
  vi.spyOn(accessRequestNotifier, 'send').mockImplementation(async (pedido) => {
    enviados.push(pedido);
  });

  return enviados;
}

beforeEach(() => {
  resetAccessRequestLimit();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// Quem quer usar o Caixa Aberto com um grupo novo pede acesso pela tela de entrada.
describe('POST /solicitacoes-acesso', () => {
  it('encaminha o pedido sem exigir conta', async () => {
    const enviados = capturarPedidos();

    const resposta = await request(createApp()).post('/solicitacoes-acesso').send(PEDIDO);

    expect(resposta.status).toBe(202);
    expect(resposta.body.mensagem).toBe(
      'Pedido enviado. Vamos responder no e-mail que você informou.',
    );
    expect(enviados).toEqual([{ ...PEDIDO, nome: 'Joana Lima' }]);
  });

  it('recusa campos vazios ou curtos dizendo o que falta', async () => {
    const enviados = capturarPedidos();

    const resposta = await request(createApp())
      .post('/solicitacoes-acesso')
      .send({ nome: '', email: 'joana', organizacao: ' ', mensagem: 'Quero usar.' });

    expect(resposta.status).toBe(400);
    expect(resposta.body.campos).toMatchObject({
      nome: 'Informe o seu nome',
      email: 'Informe um e-mail válido',
      organizacao: 'Informe o nome da organização',
      mensagem: 'Conte em poucas linhas por que o grupo quer usar o Caixa Aberto',
    });
    expect(enviados).toHaveLength(0);
  });

  // O campo-armadilha fica escondido na tela; preenchido, e robo.
  it('descarta em silêncio o pedido com o campo-armadilha preenchido', async () => {
    const enviados = capturarPedidos();

    const resposta = await request(createApp())
      .post('/solicitacoes-acesso')
      .send({ ...PEDIDO, site: 'https://spam.example' });

    expect(resposta.status).toBe(202);
    expect(enviados).toHaveLength(0);
  });

  it('avisa quando o envio falha, para a pessoa tentar de novo', async () => {
    vi.spyOn(accessRequestNotifier, 'send').mockRejectedValue(new Error('Brevo fora do ar'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const resposta = await request(createApp()).post('/solicitacoes-acesso').send(PEDIDO);

    expect(resposta.status).toBe(503);
    expect(resposta.body.erro).toBe(
      'Não foi possível enviar o pedido agora. Tente de novo em alguns minutos.',
    );
  });

  // Cada pedido gasta um envio da cota diaria do Brevo.
  it('limita a 20 pedidos por hora', async () => {
    const enviados = capturarPedidos();
    const app = createApp();

    for (let i = 0; i < 20; i++) {
      await request(app).post('/solicitacoes-acesso').send(PEDIDO).expect(202);
    }

    const resposta = await request(app).post('/solicitacoes-acesso').send(PEDIDO);

    expect(resposta.status).toBe(429);
    expect(enviados).toHaveLength(20);
  });
});
