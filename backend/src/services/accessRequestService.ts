import { AppError } from '../errors/app-error.js';
import { accessRequestNotifier } from '../notifications/accessRequestNotifier.js';
import type { AccessRequest } from '../notifications/accessRequestNotifier.js';

export const ACCESS_REQUEST_SENT = 'Pedido enviado. Vamos responder no e-mail que você informou.';
export const ACCESS_REQUEST_LIMIT =
  'Recebemos muitos pedidos nesta hora. Tente de novo mais tarde.';
export const ACCESS_REQUEST_FAILED =
  'Não foi possível enviar o pedido agora. Tente de novo em alguns minutos.';

// A rota e publica e cada pedido gasta um envio da cota diaria do Brevo. O teto e geral, e nao por
// IP: no Render a API ve o IP do proxy, e um limite por IP acabaria valendo para todos do mesmo
// jeito. Para o volume de um projeto academico, 20 pedidos por hora sobra.
const LIMIT_PER_WINDOW = 20;
const WINDOW_MS = 60 * 60 * 1000;

let recentRequests: number[] = [];

export function resetAccessRequestLimit(): void {
  recentRequests = [];
}

function takeSlot(now: number): boolean {
  recentRequests = recentRequests.filter((moment) => now - moment < WINDOW_MS);

  if (recentRequests.length >= LIMIT_PER_WINDOW) {
    return false;
  }

  recentRequests.push(now);
  return true;
}

/**
 * Encaminha o pedido de acesso de quem quer usar o Caixa Aberto com um grupo novo.
 *
 * Diferente da redefinicao de senha, a falha no envio aparece para a pessoa: aqui nao ha o que
 * esconder, e ela precisa saber que o pedido nao chegou para tentar de novo.
 */
export async function requestAccess(request: AccessRequest, now: Date = new Date()): Promise<void> {
  if (!takeSlot(now.getTime())) {
    throw new AppError(429, ACCESS_REQUEST_LIMIT);
  }

  try {
    await accessRequestNotifier.send(request);
  } catch (error) {
    console.error('Falha ao enviar o pedido de acesso', error);
    throw new AppError(503, ACCESS_REQUEST_FAILED);
  }
}
