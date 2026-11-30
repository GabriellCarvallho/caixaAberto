import { z } from 'zod';

// Variavel declarada vazia (como no .env.example) conta como ausente, e nao como valor invalido.
function opcional<T extends z.ZodType>(schema: T) {
  return z.preprocess((valor) => (valor === '' ? undefined : valor), schema.optional());
}

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.url(),
  JWT_SECRET: z.string().min(32),
  PORT: z.coerce.number().int().positive().max(65_535).default(3000),
  CORS_ORIGIN: z.url(),
  STORAGE_DRIVER: z.string().default('local'),
  UPLOAD_MAX_BYTES: z.coerce.number().int().positive().default(5_242_880),
  UPLOAD_DIR: z.string().min(1).default('uploads'),
  // Envio do link de redefinicao de senha pela API do Brevo. Sem as duas, o link vai para o log.
  BREVO_API_KEY: opcional(z.string()),
  EMAIL_REMETENTE: opcional(z.email()),
});

export type Environment = z.infer<typeof environmentSchema>;

export function readEnvironment(source: NodeJS.ProcessEnv = process.env): Environment {
  return environmentSchema.parse(source);
}
