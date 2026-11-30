import { createServer } from 'node:net';
import type { AddressInfo, Server, Socket } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import { createPrismaClient, DATABASE_CONNECTION_TIMEOUT_MS } from '../../src/database/prisma.js';

let servidor: Server | undefined;
const sockets: Socket[] = [];

afterEach(async () => {
  sockets.forEach((socket) => socket.destroy());
  sockets.length = 0;
  await new Promise<void>((resolve) => (servidor ? servidor.close(() => resolve()) : resolve()));
  servidor = undefined;
});

// Um "banco" que aceita a conexao TCP e nunca responde: e o caso da rede que trava no meio.
async function bancoQueNaoResponde(): Promise<number> {
  servidor = createServer((socket) => {
    sockets.push(socket);
  });
  await new Promise<void>((resolve) => servidor!.listen(0, '127.0.0.1', resolve));

  return (servidor.address() as AddressInfo).port;
}

describe('limite de conexão com o banco', () => {
  it('é de 10 segundos', () => {
    expect(DATABASE_CONNECTION_TIMEOUT_MS).toBe(10_000);
  });

  it('desiste do banco que não responde em vez de esperar para sempre', async () => {
    const porta = await bancoQueNaoResponde();
    const prisma = createPrismaClient(`postgresql://u:s@127.0.0.1:${porta}/db`, 300);
    const inicio = Date.now();

    await expect(prisma.$queryRaw`select 1`).rejects.toThrow();

    expect(Date.now() - inicio).toBeLessThan(5_000);
    await prisma.$disconnect();
  });
});
