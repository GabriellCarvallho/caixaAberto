import { readEnvironment } from '../config/environment.js';
import { brevoConfigFromEnvironment, escapeHtml, sendBrevoEmail, SENDER_NAME } from './brevo.js';

export interface AccessRequest {
  nome: string;
  email: string;
  organizacao: string;
  mensagem: string;
}

export interface AccessRequestNotifier {
  send(request: AccessRequest): Promise<void>;
}

export function buildAccessRequestEmail(request: AccessRequest) {
  const linhas = [
    `Nome: ${request.nome}`,
    `E-mail: ${request.email}`,
    `Organização: ${request.organizacao}`,
  ];

  return {
    subject: `Pedido de acesso: ${request.organizacao}`,
    textContent: [
      'Novo pedido de acesso ao Caixa Aberto.',
      '',
      ...linhas,
      '',
      'Por que querem usar:',
      request.mensagem,
      '',
      'Responder a este e-mail vai direto para quem pediu.',
    ].join('\n'),
    htmlContent: `<p>Novo pedido de acesso ao Caixa Aberto.</p>
<p>${linhas.map(escapeHtml).join('<br>')}</p>
<p><strong>Por que querem usar:</strong><br>${escapeHtml(request.mensagem).replace(/\n/g, '<br>')}</p>
<p>Responder a este e-mail vai direto para quem pediu.</p>`,
  };
}

// O pedido vai para a caixa do proprio projeto (o remetente verificado), com responder-para
// apontando para quem pediu. Sem o Brevo configurado, fica no log, como o link de redefinicao.
export const accessRequestNotifier: AccessRequestNotifier = {
  async send(request) {
    const config = brevoConfigFromEnvironment(readEnvironment());

    if (!config) {
      console.info(
        `[pedido de acesso] ${request.organizacao}, de ${request.nome} <${request.email}>: ${request.mensagem}`,
      );
      return;
    }

    await sendBrevoEmail(config, {
      to: [{ email: config.senderEmail, name: SENDER_NAME }],
      replyTo: { email: request.email, name: request.nome },
      ...buildAccessRequestEmail(request),
    });
  },
};
