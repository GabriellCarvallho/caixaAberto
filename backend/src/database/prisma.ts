import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../generated/prisma/client.js';

// Sem limite, o pg espera a conexao com o banco para sempre, e um problema de rede entre o Render e
// o Neon deixaria a tela parada por tempo indefinido. Com o limite, a requisicao falha em 10 segundos
// e a pessoa pode tentar de novo. Acordar o banco do Neon depois de uma pausa leva cerca de 1 segundo,
// bem abaixo disso.
export const DATABASE_CONNECTION_TIMEOUT_MS = 10_000;

export function createPrismaClient(
  databaseUrl: string,
  connectionTimeoutMillis: number = DATABASE_CONNECTION_TIMEOUT_MS,
) {
  const adapter = new PrismaPg({ connectionString: databaseUrl, connectionTimeoutMillis });
  return new PrismaClient({ adapter });
}
