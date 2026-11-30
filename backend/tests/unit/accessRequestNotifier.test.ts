import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  accessRequestNotifier,
  buildAccessRequestEmail,
} from '../../src/notifications/accessRequestNotifier.js';

const PEDIDO = {
  nome: 'Joana <Lima>',
  email: 'joana@exemplo.com',
  organizacao: 'Atlética TSI',
  mensagem: 'Linha um\nLinha dois',
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('e-mail do pedido de acesso', () => {
  it('vai para a caixa do projeto e responde para quem pediu', async () => {
    vi.stubEnv('BREVO_API_KEY', 'chave-de-teste');
    vi.stubEnv('EMAIL_REMETENTE', 'caixaaberto@exemplo.com');
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status: 201 }));
    vi.stubGlobal('fetch', fetchFn);

    await accessRequestNotifier.send(PEDIDO);

    const corpo = JSON.parse(fetchFn.mock.calls[0]![1]?.body as string);
    expect(corpo.to).toEqual([{ email: 'caixaaberto@exemplo.com', name: 'Caixa Aberto' }]);
    expect(corpo.replyTo).toEqual({ email: 'joana@exemplo.com', name: 'Joana <Lima>' });
    expect(corpo.subject).toBe('Pedido de acesso: Atlética TSI');
  });

  it('fica no log quando o Brevo não está configurado', async () => {
    vi.stubEnv('BREVO_API_KEY', '');
    vi.stubEnv('EMAIL_REMETENTE', '');
    const fetchFn = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchFn);
    const log = vi.spyOn(console, 'info').mockImplementation(() => {});

    await accessRequestNotifier.send(PEDIDO);

    expect(fetchFn).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('[pedido de acesso] Atlética TSI'));
  });

  it('escapa o texto da pessoa no HTML e mantém as quebras de linha', () => {
    const email = buildAccessRequestEmail(PEDIDO);

    expect(email.htmlContent).toContain('Joana &lt;Lima&gt;');
    expect(email.htmlContent).not.toContain('<Lima>');
    expect(email.htmlContent).toContain('Linha um<br>Linha dois');
    expect(email.textContent).toContain('Organização: Atlética TSI');
  });
});
