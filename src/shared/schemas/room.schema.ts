import { z } from 'zod';
import { slugSchema } from './agent.schema';

/**
 * Uma ligação de orquestração entre dois agentes da sala: `call` (o `from` pode chamar o `to` para
 * fazer uma parte do trabalho) ou `report` (o `from` manda relatos do que fez ao `to`).
 */
const linkSchema = z.strictObject({
  from: slugSchema,
  to: slugSchema,
  kind: z.enum(['call', 'report']),
});

/** O frontmatter de `~/.verbo-ade/rooms/<slug>/room.md`: o corpo do arquivo é a missão da sala. */
export const roomFrontmatterSchema = z.strictObject({
  name: z.string().min(1),
  description: z.string().default(''),
  /** O agente que recebe a tarefa da sala e puxa os outros. */
  lead: slugSchema,
  /** Os agentes da sala, pelo slug. */
  members: z.array(slugSchema).min(1),
  links: z.array(linkSchema).default([]),
});

/** Uma sala: o arquivo inteiro, com o nome dela (`slug`) e a missão. */
export const roomSchema = roomFrontmatterSchema.extend({
  slug: slugSchema,
  brief: z.string(),
});

export type Link = z.infer<typeof linkSchema>;
export type Room = z.infer<typeof roomSchema>;
