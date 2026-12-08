import { z } from 'zod';

const count = z.number().int().nonnegative();

/** O link de um pull request do GitHub. */
const pullUrlSchema = z
  .string()
  .regex(/^https:\/\/github\.com\/[\w-]+\/(?!\.{1,2}\/)[\w.-]+\/pull\/[1-9]\d*$/);

/** Os checks do último commit de um PR, contados pelo jeito que terminaram (ou não). */
const checksSchema = z.strictObject({
  passed: count,
  failed: count,
  pending: count,
  skipped: count,
});

/**
 * O PR como o GitHub o vê agora: o título, o estado, quem abriu, as branches, o tamanho da mudança,
 * os checks do último commit e a revisão. É lido na hora, pela conta conectada que tiver acesso.
 */
const pullDetailsSchema = z.strictObject({
  title: z.string(),
  state: z.enum(['open', 'closed', 'merged']),
  draft: z.boolean(),
  author: z.string().nullable(),
  head: z.string(),
  base: z.string(),
  additions: count,
  deletions: count,
  changedFiles: count,
  commits: count,
  comments: count,
  createdAt: z.string().min(1),
  checks: checksSchema,
  review: z.enum(['approved', 'changes-requested', 'commented', 'none']),
});
export type PullDetails = z.infer<typeof pullDetailsSchema>;

/** O PR da branch de um chat, lido agora: o link e como ele está. */
export const chatPullSchema = z.strictObject({ url: pullUrlSchema, details: pullDetailsSchema });
export type ChatPull = z.infer<typeof chatPullSchema>;
