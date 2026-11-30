import { readEnvironment } from '../config/environment.js';

export interface PasswordResetMessage {
  name: string;
  email: string;
  link: string;
  expiresAt: Date;
}

export interface PasswordResetNotifier {
  send(message: PasswordResetMessage): Promise<void>;
}

export interface BrevoConfig {
  apiKey: string;
  senderEmail: string;
}

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
const SENDER_NAME = 'Caixa Aberto';

// O pedido de redefinicao espera o envio para responder. Sem limite, uma API lenta prenderia a tela.
const BREVO_TIMEOUT_MS = 10_000;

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

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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

// Envio pela API HTTP do Brevo. O plano gratuito do Render bloqueia as portas de SMTP, entao o
// e-mail sai por HTTPS. Falha vira erro, e o servico registra no log sem mudar a resposta da tela.
export function createBrevoNotifier(
  config: BrevoConfig,
  fetchFn: typeof fetch = fetch,
): PasswordResetNotifier {
  return {
    async send(message) {
      const response = await fetchFn(BREVO_URL, {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          'api-key': config.apiKey,
        },
        body: JSON.stringify({
          sender: { name: SENDER_NAME, email: config.senderEmail },
          to: [{ email: message.email, name: message.name }],
          ...buildResetEmail(message),
        }),
        signal: AbortSignal.timeout(BREVO_TIMEOUT_MS),
      });

      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(`Brevo recusou o envio (HTTP ${response.status}): ${detail}`);
      }
    },
  };
}

// Escolhe pelo ambiente a cada envio, para a troca de variavel no Render valer sem mudar codigo.
// So uma das duas configurada e erro de configuracao: o aviso vai para o log e o link tambem.
export function notifierFromEnvironment(
  env: Pick<ReturnType<typeof readEnvironment>, 'BREVO_API_KEY' | 'EMAIL_REMETENTE'>,
): PasswordResetNotifier {
  if (env.BREVO_API_KEY && env.EMAIL_REMETENTE) {
    return createBrevoNotifier({ apiKey: env.BREVO_API_KEY, senderEmail: env.EMAIL_REMETENTE });
  }

  if (env.BREVO_API_KEY || env.EMAIL_REMETENTE) {
    console.warn(
      '[redefinicao de senha] BREVO_API_KEY e EMAIL_REMETENTE precisam estar juntas; o link vai para o log.',
    );
  }

  return logNotifier;
}

// Os testes trocam este send por um duble para ler o link sem enviar nada.
export const passwordResetNotifier: PasswordResetNotifier = {
  send(message) {
    return notifierFromEnvironment(readEnvironment()).send(message);
  },
};
