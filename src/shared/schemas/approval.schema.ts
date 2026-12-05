import { z } from 'zod';
import { storedFile } from '../kernel/stored';
import { slugSchema } from './agent.schema';
import { branchSchema, projectPathSchema } from './project.schema';

/**
 * Um item que um eval aponta e só uma pessoa decide, como o eval o identifica: uma linha de texto (na
 * política de diff de um projeto, `<caminho> [<regra>] <mensagem>`). Quem compara é o eval: a
 * aprovação vale para o item igual, não para os parecidos que aparecerem depois.
 */
export const approvalItemSchema = z.string().trim().min(1).max(1000);

/**
 * Uma aprovação de uma pessoa: quem aprovou (o `user.name` do git do projeto, em kebab-case, como em
 * `.verbo/people/`), quando, em qual chat ela confirmou o pedido, os itens e, se o pedido disse, o porquê.
 */
const approvalSchema = z.strictObject({
  by: z.string().min(1),
  at: z.string().min(1),
  /** O id do chat (o `chatIdSchema`). */
  chat: slugSchema,
  items: z.array(approvalItemSchema).min(1),
  reason: z.string().optional(),
});

/**
 * `approvals.json` da pasta privada: as aprovações desta máquina, por branch de projeto
 * (`<branch>@<pasta do projeto>`), a mais antiga primeiro. Fica fora do git: o código da branch não
 * consegue se aprovar.
 */
export const approvalsFileSchema = z.strictObject({
  version: z.literal(1),
  branches: z.record(z.string(), z.array(approvalSchema)),
});

/**
 * O que os evals e as baterias de uma branch leem, no arquivo de `VERBO_APPROVALS`: o projeto, a
 * branch, os itens aprovados (sem repetição, na ordem em que foram aprovados) e cada aprovação.
 */
const approvalsViewSchema = z.strictObject({
  version: z.literal(1),
  project: projectPathSchema,
  branch: branchSchema,
  items: z.array(approvalItemSchema),
  approvals: z.array(approvalSchema),
});

export type Approval = z.infer<typeof approvalSchema>;
export type ApprovalsFile = z.infer<typeof approvalsFileSchema>;
export type ApprovalsView = z.infer<typeof approvalsViewSchema>;

/** Os arquivos salvos deste domínio, cada um com as migrações das versões de antes (nenhuma ainda). */
export const approvalsFileStored = storedFile(approvalsFileSchema, 1, {});
export const approvalsViewStored = storedFile(approvalsViewSchema, 1, {});
