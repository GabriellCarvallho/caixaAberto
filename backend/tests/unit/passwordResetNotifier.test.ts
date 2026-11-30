import { afterEach, describe, expect, it, vi } from 'vitest';

import { readEnvironment } from '../../src/config/environment.js';

import {
  buildResetEmail,
  createBrevoNotifier,
  logNotifier,
  notifierFromEnvironment,
} from '../../src/notifications/passwordResetNotifier.js';
import type { PasswordResetMessage } from '../../src/notifications/passwordResetNotifier.js';

const MENSAGEM: PasswordResetMessage = {
  name: 'Ana <Tesoureira>',
  email: 'ana@exemplo.com',
  link: 'https://caixa-aberto-web.onrender.com/redefinir-senha?token=abc123',
  // 15:30 em UTC sao 12:30 no horario de Brasilia.
  expiresAt: new Date('2026-11-30T15:30:00.000Z'),
};

const CONFIG = { apiKey: 'chave-de-teste', senderEmail: 'caixaaberto@exemplo.com' };

function respostaDoBrevo(status: number, corpo = '{}') {
  return vi.fn<typeof fetch>().mockResolvedValue(new Response(corpo, { status }));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('envio do link de redefinição pelo Brevo', () => {
  it('chama a API do Brevo com a chave, o remetente e o destinatário', async () => {
    const fetchFn = respostaDoBrevo(201, '{"messageId":"<1@brevo>"}');

    await createBrevoNotifier(CONFIG, fetchFn).send(MENSAGEM);

    expect(fetchFn).toHaveBeenCalledOnce();
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init?.method).toBe('POST');
    expect((init?.headers as Record<string, string>)['api-key']).toBe('chave-de-teste');

    const corpo = JSON.parse(init?.body as string);
    expect(corpo.sender).toEqual({ name: 'Caixa Aberto', email: 'caixaaberto@exemplo.com' });
    expect(corpo.to).toEqual([{ email: 'ana@exemplo.com', name: 'Ana <Tesoureira>' }]);
    expect(corpo.subject).toBe('Redefinição de senha do Caixa Aberto');
    expect(corpo.textContent).toContain(MENSAGEM.link);
  });

  // O servico captura o erro e registra no log, sem mudar a resposta da tela.
  it('vira erro quando o Brevo recusa o envio', async () => {
    const fetchFn = respostaDoBrevo(401, '{"message":"Key not found"}');

    await expect(createBrevoNotifier(CONFIG, fetchFn).send(MENSAGEM)).rejects.toThrow(
      'Brevo recusou o envio (HTTP 401)',
    );
  });
});

describe('texto do e-mail', () => {
  it('mostra o prazo no horário de Brasília e escapa o nome no HTML', () => {
    const email = buildResetEmail(MENSAGEM);

    expect(email.textContent).toContain('30/11/2026, 12:30');
    expect(email.textContent).toContain('Olá, Ana <Tesoureira>.');
    expect(email.htmlContent).toContain('Olá, Ana &lt;Tesoureira&gt;.');
    expect(email.htmlContent).not.toContain('<Tesoureira>');
    expect(email.htmlContent).toContain(`href="${MENSAGEM.link}"`);
  });
});

describe('escolha do envio pelo ambiente', () => {
  it('usa o Brevo quando a chave e o remetente estão configurados', () => {
    const notifier = notifierFromEnvironment({
      BREVO_API_KEY: 'chave',
      EMAIL_REMETENTE: 'caixaaberto@exemplo.com',
    });

    expect(notifier).not.toBe(logNotifier);
  });

  it('mantém o log quando não há configuração do Brevo', () => {
    expect(notifierFromEnvironment({})).toBe(logNotifier);
  });

  it('avisa e mantém o log quando só uma das variáveis está configurada', () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(notifierFromEnvironment({ BREVO_API_KEY: 'chave' })).toBe(logNotifier);
    expect(aviso).toHaveBeenCalledWith(expect.stringContaining('precisam estar juntas'));
  });
});

describe('leitura das variáveis do Brevo', () => {
  const BASE = {
    DATABASE_URL: 'postgresql://u:s@localhost:5432/db',
    JWT_SECRET: 'x'.repeat(32),
    CORS_ORIGIN: 'http://localhost:5173',
  };

  // Copiar o .env.example como esta nao pode derrubar a API.
  it('trata as variáveis vazias como ausentes', () => {
    const env = readEnvironment({ ...BASE, BREVO_API_KEY: '', EMAIL_REMETENTE: '' });

    expect(env.BREVO_API_KEY).toBeUndefined();
    expect(env.EMAIL_REMETENTE).toBeUndefined();
  });

  it('recusa um remetente que não é e-mail', () => {
    expect(() => readEnvironment({ ...BASE, EMAIL_REMETENTE: 'caixa aberto' })).toThrow();
  });
});
