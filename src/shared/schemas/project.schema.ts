import { z } from 'zod';
import { storedFile } from '../kernel/stored';
import { runtimeSchema, slugSchema } from './agent.schema';

/**
 * A pasta de um projeto: o caminho absoluto da raiz (no Linux e no macOS, `/…`; no Windows, `C:\…`),
 * na máquina do servidor. É onde a `.verbo` mora e onde os chats do projeto trabalham.
 */
export const projectPathSchema = z
  .string()
  .regex(/^(?:\/|[A-Za-z]:[\\/])/, 'Use o caminho absoluto da pasta do projeto.');

/**
 * O nome de uma branch (ou de uma referência, como `origin/main`) do git: sem espaços, sem `..`, sem
 * os caracteres que o git recusa e sem começar por `-` (que viraria uma opção).
 */
export const branchSchema = z
  .string()
  .regex(/^(?!-)(?!.*\.\.)(?!.*\/$)[^\s~^:?*[\\]+$/, 'Use um nome de branch do git.');

/**
 * O `.verbo/verbo.yaml` de um projeto: a versão, o nome do ambiente e a branch base (de onde os
 * sandboxes saem, quando não se diz outra). É o que marca a pasta como um projeto do Verbo ADE (sem
 * ele, o nome é o da pasta).
 */
export const manifestSchema = z.strictObject({
  version: z.literal(1),
  name: z.string().min(1),
  base: branchSchema.optional(),
});

/**
 * O `.verbo/people/<pessoa>.yaml` de um projeto, versionado junto com ele: como cada agente do
 * projeto roda para essa pessoa (o provedor, o modelo, o esforço e as permissões) e, quando ela tem
 * mais de uma conta do provedor, qual conta cada agente usa (o id da conta) e os gatilhos do
 * projeto que disparam na máquina dela (os slugs de `.verbo/triggers/`). Cada pessoa só mexe no
 * próprio arquivo; o agente sem runtime roda com o padrão do `agent.md`.
 */
export const personFileSchema = z.strictObject({
  version: z.literal(1),
  runtimes: z.record(slugSchema, runtimeSchema),
  accounts: z.record(slugSchema, slugSchema).optional(),
  triggers: z.array(slugSchema).optional(),
});

/** O `projects.yaml` da pasta privada: os projetos abertos nesta máquina (os caminhos, que são dela). */
export const openedFileSchema = z.strictObject({
  version: z.literal(1),
  projects: z.array(projectPathSchema),
});

/**
 * Um projeto aberto: a pasta, o nome (o do `verbo.yaml`, senão o da pasta) e quem é a pessoa nele (o
 * `user.name` do git, em kebab-case: o nome do arquivo dela em `people/`; `null` sem ele).
 */
export const projectSchema = z.strictObject({
  path: projectPathSchema,
  name: z.string().min(1),
  person: slugSchema.nullable(),
});

export type Manifest = z.infer<typeof manifestSchema>;
export type Project = z.infer<typeof projectSchema>;

/** Os arquivos salvos deste domínio, cada um com as migrações das versões de antes (nenhuma ainda). */
export const manifestStored = storedFile(manifestSchema, 1, {});
export const personFileStored = storedFile(personFileSchema, 1, {});
export const openedFileStored = storedFile(openedFileSchema, 1, {});
