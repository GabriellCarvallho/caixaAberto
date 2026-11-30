import type { Environment } from '../config/environment.js';

export interface BrevoConfig {
  apiKey: string;
  senderEmail: string;
}

export interface BrevoContact {
  email: string;
  name: string;
}

export interface BrevoEmail {
  to: BrevoContact[];
  replyTo?: BrevoContact;
  subject: string;
  textContent: string;
  htmlContent: string;
}

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
export const SENDER_NAME = 'Caixa Aberto';

// Quem pede espera o envio para ter resposta. Sem limite, uma API lenta prenderia a tela.
const BREVO_TIMEOUT_MS = 10_000;

// Le as credenciais do ambiente. Sem as duas (desenvolvimento, testes e CI), nao ha envio e cada
// uso cai no log. So uma das duas e erro de configuracao, e o aviso vai para o log.
export function brevoConfigFromEnvironment(
  env: Pick<Environment, 'BREVO_API_KEY' | 'EMAIL_REMETENTE'>,
): BrevoConfig | null {
  if (env.BREVO_API_KEY && env.EMAIL_REMETENTE) {
    return { apiKey: env.BREVO_API_KEY, senderEmail: env.EMAIL_REMETENTE };
  }

  if (env.BREVO_API_KEY || env.EMAIL_REMETENTE) {
    console.warn(
      '[e-mail] BREVO_API_KEY e EMAIL_REMETENTE precisam estar juntas; o envio vai para o log.',
    );
  }

  return null;
}

// Envio pela API HTTP do Brevo. O plano gratuito do Render bloqueia as portas de SMTP, entao o
// e-mail sai por HTTPS. Recusa do Brevo vira erro, e quem chama decide o que mostrar.
export async function sendBrevoEmail(
  config: BrevoConfig,
  email: BrevoEmail,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const response = await fetchFn(BREVO_URL, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': config.apiKey,
    },
    body: JSON.stringify({
      sender: { name: SENDER_NAME, email: config.senderEmail },
      ...email,
    }),
    signal: AbortSignal.timeout(BREVO_TIMEOUT_MS),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Brevo recusou o envio (HTTP ${response.status}): ${detail}`);
  }
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
