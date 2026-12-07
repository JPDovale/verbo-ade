import { z } from 'zod';
import { slugSchema } from '../schemas/agent.schema';
import { projectPathSchema } from '../schemas/project.schema';
import {
  brokenTriggerSchema,
  cronSchema,
  pullsFileSchema,
  scheduleFileSchema,
  timezoneSchema,
  triggerRunSchema,
  triggerSchema,
} from '../schemas/trigger.schema';
import { defineContract } from '../kernel/contract';
import { defineEvents } from '../kernel/events';

const byTrigger = z.strictObject({ project: projectPathSchema, slug: slugSchema });

/** Onde gravar: o projeto e o gatilho (sem `slug`, um novo). */
const saving = { project: projectPathSchema, slug: slugSchema.optional() };

/**
 * Os gatilhos: em `.verbo/triggers/` de cada projeto, versionados com ele, cada um liga um cron (ou a
 * fila dos pull requests abertos) a um agente do projeto. Quem liga um gatilho na própria máquina é cada pessoa (no arquivo dela em
 * `.verbo/people/`); o servidor dispara os ligados, inclusive os horários que passaram com a máquina
 * desligada, assim que ele sobe.
 */
export const triggersContract = defineContract('triggers', {
  /** Os gatilhos de um projeto (sem ele, os de todos os abertos) e os arquivos que não se leem. */
  list: {
    input: z.strictObject({ project: projectPathSchema.optional() }),
    output: z.strictObject({
      triggers: z.array(triggerSchema),
      invalid: z.array(brokenTriggerSchema),
    }),
  },
  /** Grava um gatilho (sem `slug`, cria um, já ligado para quem criou). */
  save: {
    // Pelo `on` (o de horário não tem), para o erro ser o do jeito pedido, não o da união.
    input: z.discriminatedUnion('on', [
      z.strictObject({ ...saving, ...scheduleFileSchema.shape, on: z.undefined().optional() }),
      z.strictObject({ ...saving, ...pullsFileSchema.shape }),
    ]),
    output: triggerSchema,
  },
  /** Apaga o gatilho do projeto (os chats das execuções ficam). */
  remove: { input: byTrigger, output: byTrigger },
  /** Liga ou desliga o gatilho para a pessoa, nesta máquina. */
  arm: {
    input: z.strictObject({ project: projectPathSchema, slug: slugSchema, on: z.boolean() }),
    output: triggerSchema,
  },
  /** Dispara o gatilho agora, fora do horário: a execução que começou. */
  fire: { input: byTrigger, output: triggerRunSchema },
  /** Os próximos horários de uma expressão no fuso, para conferir antes de gravar. */
  preview: {
    input: z.strictObject({ cron: cronSchema, timezone: timezoneSchema }),
    output: z.strictObject({ next: z.array(z.string()) }),
  },
});

/** O que o servidor avisa dos gatilhos: `changed`, os de um projeto mudaram (gravado, ligado, disparado). */
export const triggersEvents = defineEvents('triggers', {
  changed: z.strictObject({ project: projectPathSchema }),
});
