import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { ROLE_NAMES } from './roles.js';

/** O manifesto de qualidade: onde cada papel mora no app, e as pastas de cada ferramenta. */
const MANIFEST_FILE = '.quality/quality.json';

const sentence = z.string().min(10, 'Uma frase dizendo o que mora ali.');

const folder = z.strictObject({ role: z.enum(ROLE_NAMES), description: sentence });

const manifestSchema = z.strictObject({
  version: z.literal(1),
  app: z.strictObject({
    entries: z.record(z.string(), sentence),
    folders: z.record(z.string(), folder),
    packages: z.strictObject({
      shared: z.array(z.string()),
      main: z.array(z.string()),
      /** O servidor: sem ele, o servidor não importa pacote nenhum fora dos adapters. */
      server: z.array(z.string()).optional(),
      preload: z.array(z.string()),
      renderer: z.array(z.string()),
      /** Bibliotecas de UI: só as primitives as importam (VERBO-S019). */
      primitives: z.array(z.string()),
    }),
    /**
     * Os fornecedores das integrações (os harnesses, o GitHub, o docker…): o nome de um só aparece
     * no adapter dele, nos mocks, na montagem e na marca (VERBO-S021).
     */
    vendors: z.array(z.string().min(1)).optional(),
    /**
     * Os arquivos que gravam no disco, cada um com o motivo (VERBO-S024): o adapter de documentos, o
     * de segredos e os que gravam fora de uma raiz. Neles, o arquivo inteiro vai num temporário novo.
     */
    writers: z.record(z.string(), sentence).optional(),
    /**
     * Os hooks que podem ter relógio (`setInterval`, `setTimeout`): a amostragem do que vem de fora
     * do app. O resto do renderer lê pelos eventos do servidor (VERBO-S028).
     */
    timers: z.array(z.string().min(1)).optional(),
    /**
     * Os módulos do servidor (`src/server/modules/<módulo>`) e os módulos que cada um usa: o grafo,
     * sem ciclo. Um módulo só importa outro por uma aresta daqui e pela porta dele (VERBO-S030).
     */
    modules: z.record(z.string(), z.array(z.string())).optional(),
  }),
  tools: z.record(z.string(), z.strictObject({ folders: z.record(z.string(), sentence) })),
});

export type Manifest = z.infer<typeof manifestSchema>;
export type FolderDeclaration = z.infer<typeof folder>;

function parseManifest(raw: unknown): Manifest {
  const parsed = manifestSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  const issues = parsed.error.issues.map(
    (issue) => `${issue.path.join('.') || '(raiz)'}: ${issue.message}`,
  );
  throw new Error(`${MANIFEST_FILE} inválido: ${issues.join('; ')}`);
}

export function readManifest(root: string): Manifest {
  return parseManifest(JSON.parse(readFileSync(join(root, MANIFEST_FILE), 'utf8')));
}
