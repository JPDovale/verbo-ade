import { z } from 'zod';
import { sandboxSchema } from '../schemas/sandbox.schema';
import { sizeSchema, terminalSchema } from '../schemas/terminal.schema';
import { defineContract } from '../kernel/contract';
import { defineEvents } from '../kernel/events';

const byId = z.strictObject({ id: terminalSchema.shape.id });

/**
 * Os terminais dos sandboxes: um shell de verdade (um PTY) na máquina do servidor, na pasta do
 * sandbox e com o ambiente da aplicação dele (as portas, o `docker` do sandbox). A sessão continua
 * viva com a janela fechada, até alguém a fechar ou o servidor sair.
 */
export const terminalsContract = defineContract('terminals', {
  /** As sessões de um sandbox, na ordem em que foram abertas. */
  list: {
    input: z.strictObject({ sandbox: sandboxSchema.shape.id }),
    output: z.strictObject({ terminals: z.array(terminalSchema) }),
  },
  /** Abre um shell no sandbox, do tamanho da tela de quem pede. */
  open: {
    input: sizeSchema.extend({ sandbox: sandboxSchema.shape.id }),
    output: terminalSchema,
  },
  /**
   * A saída a partir de `from` (quantos caracteres já foram lidos): sem nada novo, espera um pouco
   * por mais. `next` é de onde continuar; `exited`, que o shell saiu (com o `code`).
   */
  read: {
    input: byId.extend({ from: z.number().int().min(0) }),
    output: z.strictObject({
      data: z.string(),
      next: z.number().int().min(0),
      exited: z.boolean(),
      code: z.number().int().nullable(),
    }),
  },
  /** O que a pessoa digitou. */
  write: { input: byId.extend({ data: z.string().max(65_536) }), output: byId },
  /** A tela mudou de tamanho. */
  resize: { input: byId.extend(sizeSchema.shape), output: byId },
  /** Fecha a sessão: o shell (e o que ele rodava) sai. */
  close: { input: byId, output: byId },
});

/** O que o servidor avisa dos terminais: `wrote`, a sessão escreveu (ou o shell saiu). */
export const terminalsEvents = defineEvents('terminals', { wrote: byId });
