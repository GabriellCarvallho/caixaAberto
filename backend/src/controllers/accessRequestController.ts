import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';

import * as accessRequestService from '../services/accessRequestService.js';

function texto(rotulo: string, minimo: number, maximo: number) {
  return z
    .string({ error: rotulo })
    .trim()
    .min(minimo, rotulo)
    .max(maximo, `Use no máximo ${maximo} caracteres`);
}

const accessRequestBodySchema = z
  .object({
    nome: texto('Informe o seu nome', 2, 150),
    email: z
      .string({ error: 'Informe o seu e-mail' })
      .trim()
      .pipe(z.email('Informe um e-mail válido')),
    organizacao: texto('Informe o nome da organização', 2, 150),
    mensagem: texto('Conte em poucas linhas por que o grupo quer usar o Caixa Aberto', 20, 2000),
    // Campo-armadilha: fica escondido na tela. So robo preenche, e o pedido e descartado.
    site: z.string().optional(),
  })
  .strict();

export async function requestAccess(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { site, ...pedido } = accessRequestBodySchema.parse(request.body);

    // O robo recebe a mesma resposta de sucesso, para nao aprender a contornar a armadilha.
    if (!site) {
      await accessRequestService.requestAccess(pedido);
    }

    response.status(202).json({ mensagem: accessRequestService.ACCESS_REQUEST_SENT });
  } catch (error) {
    next(error);
  }
}
