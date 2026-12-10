import { z } from 'zod';
import { storedFile } from '../kernel/stored';

/** Um nome ou um caminho que uma aba guarda (o slug, o id, a raiz de um projeto). */
const textSchema = z.string().min(1);

/** De onde vem o que a aba mostra: o projeto (a pasta dele); sem um, a pasta pessoal. */
const placed = { project: textSchema.optional() };

/**
 * O que uma aba da mesa de janelas mostra. Uma fonte só: o layout das janelas (o `tilesReducer`) e a
 * disposição salva de cada contexto usam este tipo.
 */
const tabContextSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('welcome') }),
  z.strictObject({ kind: z.literal('agent'), slug: textSchema, ...placed }),
  z.strictObject({ kind: z.literal('room'), slug: textSchema, ...placed }),
  z.strictObject({ kind: z.literal('new-agent'), ...placed }),
  z.strictObject({ kind: z.literal('new-room'), ...placed }),
  /** A galeria dos agentes e das salas de um lugar. */
  z.strictObject({ kind: z.literal('gallery'), ...placed }),
  /** Um chat (o slug é o id dele). */
  z.strictObject({ kind: z.literal('chat'), slug: textSchema, ...placed }),
  /** O começo de um chat novo. */
  z.strictObject({ kind: z.literal('new-chat'), ...placed }),
  /** Um sandbox (o slug é o id dele). */
  z.strictObject({ kind: z.literal('sandbox'), slug: textSchema }),
  /** A criação de um sandbox no projeto (o slug é a raiz dele). */
  z.strictObject({ kind: z.literal('new-sandbox'), slug: textSchema }),
  /** Os testes do projeto (o slug é a raiz dele). */
  z.strictObject({ kind: z.literal('tests'), slug: textSchema }),
  /** Uma execução de testes (o slug é o id dela), com o detalhe e a saída. */
  z.strictObject({ kind: z.literal('test-run'), slug: textSchema, project: textSchema }),
  /** A fila de comandos dos agentes no projeto (o slug é a raiz dele). */
  z.strictObject({ kind: z.literal('commands'), slug: textSchema }),
  /** As configurações da pessoa no projeto (o slug é a raiz dele). */
  z.strictObject({ kind: z.literal('mine'), slug: textSchema }),
  /** O navegador embutido (as abas do contexto da mesa). */
  z.strictObject({ kind: z.literal('browser') }),
  /** A página das automações: os gatilhos do projeto do contexto da mesa. */
  z.strictObject({ kind: z.literal('automations') }),
]);

/** Uma janela: as abas, da esquerda para a direita, e a que está à mostra. */
const frameSchema = z.strictObject({
  tabs: z.array(z.string().min(1)),
  active: z.string().min(1),
});

/**
 * A mesa de um contexto como fica salva: as colunas de janelas, as abas de cada janela, o que cada
 * aba mostra, o próximo id, a janela em foco, a maximizada e os tamanhos. O tamanho do palco não vai:
 * ele se mede de novo ao abrir.
 */
const deskSchema = z.strictObject({
  columns: z.array(z.array(z.string().min(1))),
  frames: z.record(z.string(), frameSchema),
  contexts: z.record(z.string(), tabContextSchema),
  next: z.number().int().nonnegative(),
  focused: z.string().min(1).optional(),
  maximized: z.string().min(1).optional(),
  widths: z.array(z.number().positive()).optional(),
  heights: z.record(z.string(), z.number().positive()).optional(),
});

/**
 * A disposição das janelas guardada neste aparelho (no `localStorage`, chave `verbo-ade.desks`):
 * uma mesa por contexto (`''` é a Pessoal; um projeto, pela raiz).
 */
const deskFileSchema = z.strictObject({
  version: z.literal(1),
  desks: z.record(z.string(), deskSchema),
});

export type TabContext = z.infer<typeof tabContextSchema>;

/** A disposição salva, com as migrações das versões de antes (nenhuma ainda). */
export const deskStored = storedFile(deskFileSchema, 1, {});
