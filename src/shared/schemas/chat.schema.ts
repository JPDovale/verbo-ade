import { z } from 'zod';
import { runtimeSchema, slugSchema, type Runtime } from './agent.schema';

/** O id de um chat: o nome da pasta dele em `~/.imago/chats/` (kebab-case, nunca sai da pasta). */
export const chatIdSchema = slugSchema;

/** Um caminho relativo à pasta do chat (`attachments/…`, `outputs/…`), sem subir de pasta. */
export const chatPathSchema = z
  .string()
  .regex(/^(?:attachments|outputs)\/[A-Za-z0-9._-]+$/, 'Um arquivo de attachments/ ou outputs/.');

/** Os tipos de imagem que o chat aceita. */
export const mediaTypeSchema = z.enum(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

/**
 * O frontmatter de `chats/<id>/chat.md`. Diz como o chat roda (o `runtime`, igual ao de um agente:
 * provedor, modelo, esforço e permissões), nunca a conta: a conta é uma escolha de cada máquina
 * (`chats.yaml`, na pasta privada), e o arquivo continua portátil.
 */
export const chatFrontmatterSchema = z.strictObject({
  title: z.string(),
  runtime: runtimeSchema,
  /** Quando o chat nasceu (ISO 8601). */
  createdAt: z.string().min(1),
  /** A sessão do provedor (o `session_id` do Claude Code, a thread do Codex), para continuar a conversa. */
  session: z.string().min(1).optional(),
});

/** Um chat: o frontmatter e o id (a pasta). */
export const chatSchema = chatFrontmatterSchema.extend({ id: chatIdSchema });

const at = z.string().min(1);

/**
 * Um evento do histórico, uma linha de `chats/<id>/messages.jsonl`. É o mesmo para todo provedor:
 * cada provedor só traduz o que o SDK dele manda para estes eventos, e quem grava é o chat.
 */
export const chatEventSchema = z.discriminatedUnion('type', [
  /** O que a pessoa mandou: o texto e as imagens (em `attachments/`). */
  z.strictObject({
    type: z.literal('user'),
    at,
    text: z.string(),
    images: z.array(chatPathSchema),
  }),
  /** Um trecho de texto do assistente. */
  z.strictObject({ type: z.literal('text'), at, text: z.string() }),
  /** O raciocínio que o provedor expõe (quando expõe). */
  z.strictObject({ type: z.literal('reasoning'), at, text: z.string() }),
  /** O assistente chamou uma ferramenta (um comando, uma edição…): o nome e um resumo da entrada. */
  z.strictObject({
    type: z.literal('tool'),
    at,
    call: z.string().min(1),
    name: z.string().min(1),
    input: z.string(),
  }),
  /**
   * O resultado de uma ferramenta: um resumo curto e, quando ela produziu saída, o arquivo com a
   * saída inteira (`outputs/<call>.log`, fora do git).
   */
  z.strictObject({
    type: z.literal('result'),
    at,
    call: z.string().min(1),
    ok: z.boolean(),
    summary: z.string(),
    output: chatPathSchema.optional(),
  }),
  /** Uma imagem que o assistente produziu ou mostrou (em `attachments/`). */
  z.strictObject({ type: z.literal('image'), at, path: chatPathSchema }),
  z.strictObject({ type: z.literal('error'), at, message: z.string() }),
  /** O fim de um turno: se ele terminou bem. */
  z.strictObject({ type: z.literal('end'), at, ok: z.boolean() }),
]);

/** Uma imagem que chega do renderer: o nome original, o tipo e os bytes em base64. */
export const imageInputSchema = z.strictObject({
  name: z.string().min(1),
  mediaType: mediaTypeSchema,
  data: z.base64().max(14_000_000),
});

/** `chats.yaml`, na pasta privada: qual conta cada chat usa nesta máquina. */
export const chatLinksFileSchema = z.strictObject({
  version: z.literal(1),
  chats: z.record(chatIdSchema, slugSchema),
});

export type Chat = z.infer<typeof chatSchema>;
export type ChatEvent = z.infer<typeof chatEventSchema>;
export type ImageInput = z.infer<typeof imageInputSchema>;
export type MediaType = z.infer<typeof mediaTypeSchema>;

/** Uma imagem de um turno, já gravada: o caminho absoluto (o Codex lê do disco) e os bytes. */
export interface TurnImage {
  readonly path: string;
  readonly mediaType: MediaType;
  readonly data: string;
}

/** Um turno para o provedor: o que a pessoa mandou, onde ele trabalha e de que conversa continua. */
export interface Turn {
  readonly prompt: string;
  readonly images: readonly TurnImage[];
  readonly cwd: string;
  /** O provedor, o modelo, o esforço e as permissões do chat. */
  readonly runtime: Runtime;
  /** A sessão do provedor a continuar; sem ela, uma conversa nova. */
  readonly session: string | undefined;
  /** Recebe como interromper o turno (o provedor chama logo ao começar). */
  readonly onStop: (stop: () => void) => void;
}

/**
 * O que o provedor manda durante um turno, antes de ser gravado. É o evento do histórico sem a hora,
 * com a saída da ferramenta inteira (o chat a grava em `outputs/`) e a imagem em bytes.
 */
export type TurnEvent =
  | { readonly type: 'text' | 'reasoning'; readonly text: string }
  | { readonly type: 'tool'; readonly call: string; readonly name: string; readonly input: string }
  | {
      readonly type: 'result';
      readonly call: string;
      readonly ok: boolean;
      readonly summary: string;
      /** A saída inteira (de um comando); vazia quando não houve. */
      readonly output: string;
    }
  | { readonly type: 'image'; readonly mediaType: MediaType; readonly data: string }
  | { readonly type: 'error'; readonly message: string };

/** Como um turno terminou: a sessão do provedor (para o próximo turno) e se deu certo. */
export interface TurnOutcome {
  readonly session: string | undefined;
  readonly ok: boolean;
}
