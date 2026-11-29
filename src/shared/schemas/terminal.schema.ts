import { z } from 'zod';
import { sandboxSchema } from './sandbox.schema';

/** O id de uma sessão de terminal. */
const terminalIdSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

/** Uma sessão de terminal de um sandbox: o número dela nele e se o shell já saiu. */
export const terminalSchema = z.strictObject({
  id: terminalIdSchema,
  sandbox: sandboxSchema.shape.id,
  number: z.number().int().min(1),
  exited: z.boolean(),
});

/** O tamanho da tela de um terminal, em caracteres. */
export const sizeSchema = z.strictObject({
  cols: z.number().int().min(1).max(1000),
  rows: z.number().int().min(1).max(1000),
});

export type Terminal = z.infer<typeof terminalSchema>;
export type TerminalSize = z.infer<typeof sizeSchema>;
