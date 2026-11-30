import { readEnvironment } from '../config/environment.js';
import type { Environment } from '../config/environment.js';
import { brevoConfigFromEnvironment, escapeHtml, sendBrevoEmail } from './brevo.js';
import type { BrevoConfig } from './brevo.js';

export interface PasswordResetMessage {
  name: string;
  email: string;
  link: string;
  expiresAt: Date;
}

export interface PasswordResetNotifier {
  send(message: PasswordResetMessage): Promise<void>;
}

// Sem as credenciais do Brevo (desenvolvimento, testes e CI), o link vai para o log do servidor.
export const logNotifier: PasswordResetNotifier = {
  async send(message) {
    console.info(
      `[redefinicao de senha] link para ${message.email}, valido ate ${message.expiresAt.toISOString()}: ${message.link}`,
    );
  },
};

function formatExpiry(expiresAt: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Fortaleza',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(expiresAt);
}

export function buildResetEmail(message: PasswordResetMessage) {
  const expiry = formatExpiry(message.expiresAt);
  const name = escapeHtml(message.name);
  const link = escapeHtml(message.link);

  return {
    subject: 'Redefinição de senha do Caixa Aberto',
    textContent: [
      `Olá, ${message.name}.`,
      '',
      'Recebemos um pedido para redefinir a senha da sua conta no Caixa Aberto.',
      `Para escolher uma nova senha, abra o link abaixo até ${expiry} (horário de Brasília):`,
      '',
      message.link,
      '',
      'O link vale para um único uso. Se você não pediu a redefinição, ignore este e-mail: a senha atual continua valendo.',
    ].join('\n'),
    htmlContent: `<p>Olá, ${name}.</p>
<p>Recebemos um pedido para redefinir a senha da sua conta no Caixa Aberto.</p>
<p>Para escolher uma nova senha, abra o link abaixo até ${expiry} (horário de Brasília):</p>
<p><a href="${link}">Redefinir minha senha</a></p>
<p>Se o botão não abrir, copie este endereço no navegador:<br>${link}</p>
<p>O link vale para um único uso. Se você não pediu a redefinição, ignore este e-mail: a senha atual continua valendo.</p>`,
  };
}

export function createBrevoNotifier(
  config: BrevoConfig,
  fetchFn: typeof fetch = fetch,
): PasswordResetNotifier {
  return {
    send(message) {
      return sendBrevoEmail(
        config,
        { to: [{ email: message.email, name: message.name }], ...buildResetEmail(message) },
        fetchFn,
      );
    },
  };
}

// Escolhe pelo ambiente a cada envio, para a troca de variavel no Render valer sem mudar codigo.
export function notifierFromEnvironment(
  env: Pick<Environment, 'BREVO_API_KEY' | 'EMAIL_REMETENTE'>,
): PasswordResetNotifier {
  const config = brevoConfigFromEnvironment(env);

  return config ? createBrevoNotifier(config) : logNotifier;
}

// Os testes trocam este send por um duble para ler o link sem enviar nada.
export const passwordResetNotifier: PasswordResetNotifier = {
  send(message) {
    return notifierFromEnvironment(readEnvironment()).send(message);
  },
};
