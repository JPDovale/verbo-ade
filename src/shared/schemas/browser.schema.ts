import { z } from 'zod';
import { chatIdSchema } from './chat.schema';

/** O id de uma aba do navegador embutido (`b1`, `b2`…). */
export const tabIdSchema = z.string().regex(/^b\d{1,9}$/, 'O id de uma aba (b1, b2…).');

/** Quem abriu uma aba: um chat (o id e o título, para a pessoa saber qual agente a usa). */
const tabOwnerSchema = z.strictObject({
  chat: chatIdSchema,
  title: z.string().max(200),
});

/** Uma aba do navegador embutido, como a interface a mostra. */
const browserTabSchema = z.strictObject({
  id: tabIdSchema,
  url: z.string(),
  title: z.string(),
  loading: z.boolean(),
  back: z.boolean(),
  forward: z.boolean(),
  /** O chat que abriu a aba; uma aba da pessoa não tem dono. */
  owner: tabOwnerSchema.nullable(),
});

/**
 * O navegador embutido: as abas, a que está à mostra e quantas vezes um agente o mexeu de um jeito
 * que se vê (a interface abre a janela do navegador quando o número sobe).
 */
export const browserStateSchema = z.strictObject({
  tabs: z.array(browserTabSchema),
  active: tabIdSchema.nullable(),
  driven: z.number().int().nonnegative(),
});

/** Onde a página aparece, dentro da janela do app (em pixels da página do app). */
export const boundsSchema = z.strictObject({
  x: z.number().int(),
  y: z.number().int(),
  width: z.number().int().nonnegative(),
  height: z.number().int().nonnegative(),
});

/** Um endereço, ou um passo do histórico da aba. */
export const destinationSchema = z.union([
  z.enum(['back', 'forward', 'reload', 'stop']),
  z.string().min(1).max(8000),
]);

/** O elemento de uma página, pela referência que a leitura dela deu (`e12`). */
const refSchema = z.string().regex(/^e\d{1,7}$/, 'Uma referência da leitura da página (e12).');

/** Um ponto da página, em pixels a partir do canto de cima, à esquerda. */
const pointSchema = z.number().int().nonnegative().max(100_000);

/** O que um agente pede ao navegador. */
export const browserActionSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('tabs') }),
  z.strictObject({ kind: z.literal('open'), url: z.string().min(1).max(8000).optional() }),
  z.strictObject({ kind: z.literal('select') }),
  z.strictObject({ kind: z.literal('close') }),
  z.strictObject({ kind: z.literal('navigate'), to: destinationSchema }),
  z.strictObject({
    kind: z.literal('read'),
    find: z.string().min(1).max(200).optional(),
    max: z.number().int().min(1_000).max(200_000).optional(),
  }),
  z.strictObject({ kind: z.literal('screenshot') }),
  z.strictObject({
    kind: z.literal('click'),
    ref: refSchema.optional(),
    x: pointSchema.optional(),
    y: pointSchema.optional(),
    double: z.boolean().optional(),
  }),
  z.strictObject({
    kind: z.literal('type'),
    text: z.string().max(100_000),
    ref: refSchema.optional(),
    clear: z.boolean().optional(),
    submit: z.boolean().optional(),
  }),
  z.strictObject({ kind: z.literal('press'), key: z.string().min(1).max(60) }),
  z.strictObject({
    kind: z.literal('scroll'),
    direction: z.enum(['up', 'down', 'left', 'right']),
    amount: z.number().int().min(1).max(50).optional(),
    ref: refSchema.optional(),
  }),
  z.strictObject({ kind: z.literal('evaluate'), script: z.string().min(1).max(100_000) }),
  z.strictObject({
    kind: z.literal('logs'),
    source: z.enum(['console', 'network']),
    errors: z.boolean().optional(),
    filter: z.string().min(1).max(200).optional(),
  }),
  z.strictObject({
    kind: z.literal('wait'),
    text: z.string().min(1).max(500).optional(),
    seconds: z.number().min(0).max(60).optional(),
  }),
]);

/**
 * Um pedido de um agente ao navegador da interface: o id (para casar a resposta), o chat que pede
 * (a aba dele, quando não diz outra) e a aba, se diz.
 */
export const browserCommandSchema = z.strictObject({
  id: z.string().min(1).max(80),
  owner: tabOwnerSchema,
  tab: tabIdSchema.optional(),
  action: browserActionSchema,
});

/** O que o navegador responde: o texto ao modelo e, numa captura, a imagem. */
export const browserReplySchema = z.strictObject({
  text: z.string(),
  image: z
    .strictObject({ mediaType: z.enum(['image/png', 'image/jpeg']), data: z.string().min(1) })
    .optional(),
});

/** O id de uma interface que oferece o navegador ao servidor (um por janela do app aberta). */
export const pilotIdSchema = z.string().regex(/^[a-z0-9-]{4,64}$/, 'O id de uma interface.');

export type TabId = z.infer<typeof tabIdSchema>;
export type TabOwner = z.infer<typeof tabOwnerSchema>;
export type BrowserTab = z.infer<typeof browserTabSchema>;
export type BrowserState = z.infer<typeof browserStateSchema>;
export type Bounds = z.infer<typeof boundsSchema>;
export type Destination = z.infer<typeof destinationSchema>;
export type BrowserAction = z.infer<typeof browserActionSchema>;
export type BrowserCommand = z.infer<typeof browserCommandSchema>;
export type BrowserReply = z.infer<typeof browserReplySchema>;
