import { z } from 'zod';
import { storedFile } from '../kernel/stored';
import { parseCron, validTimezone } from '../kernel/cron';
import { slugSchema } from './agent.schema';
import { projectPathSchema } from './project.schema';

/** Uma expressão cron de cinco campos (`0 9 * * 1-5`) ou um atalho (`@daily`). */
export const cronSchema = z
  .string()
  .trim()
  .superRefine((text, context) => {
    const parsed = parseCron(text);
    if (!parsed.ok) context.addIssue({ code: 'custom', message: parsed.error.message });
  });

/** Um fuso da IANA (`America/Sao_Paulo`): os horários do cron são a hora de parede dele. */
export const timezoneSchema = z
  .string()
  .min(1)
  .refine(validTimezone, 'Use um fuso da IANA, como America/Sao_Paulo.');

/**
 * Um gatilho do projeto, em `.verbo/triggers/<slug>.yaml`, versionado com ele: quando ele dispara (o
 * cron, na hora de parede do fuso) e o agente do projeto que roda a cada disparo, com as instruções
 * dele. Se ele dispara nesta máquina é escolha de cada pessoa (`triggers` em `.verbo/people/`).
 */
export const triggerFileSchema = z.strictObject({
  name: z.string().trim().min(1),
  agent: slugSchema,
  cron: cronSchema,
  timezone: timezoneSchema,
});

/** Uma execução de um gatilho nesta máquina. */
export const triggerRunSchema = z.strictObject({
  /** O horário previsto pelo cron (num disparo pela interface, a hora do clique). */
  scheduled: z.string(),
  /** Quando ela começou de fato. */
  at: z.string(),
  /** Começou bem depois do horário: a máquina (ou o servidor) estava desligada na hora. */
  late: z.boolean(),
  /** A pessoa disparou pela interface, fora do horário. */
  manual: z.boolean(),
  /** O chat do agente nesta execução (`null` quando ela nem começou). */
  chat: z.string().nullable(),
  /** Por que ela não começou (ou falhou ao começar). */
  error: z.string().optional(),
});

/** Um gatilho do projeto como a interface o mostra: o arquivo, se ele dispara para a pessoa e as execuções. */
export const triggerSchema = z.strictObject({
  project: projectPathSchema,
  slug: slugSchema,
  ...triggerFileSchema.shape,
  /** Ligado para a pessoa: dispara nesta máquina. */
  armed: z.boolean(),
  /** O próximo horário do cron (ligado ou não), em ISO 8601; `null` se não há outro. */
  next: z.string().nullable(),
  /** A última execução ainda está rodando: o próximo horário só dispara depois que ela acaba. */
  running: z.boolean(),
  /** As últimas execuções nesta máquina, da mais nova para a mais antiga. */
  runs: z.array(triggerRunSchema),
});

/** Um arquivo de gatilho que não se lê: o projeto, o caminho na raiz dele e o problema. */
export const brokenTriggerSchema = z.strictObject({
  project: projectPathSchema,
  path: z.string(),
  message: z.string(),
});

/**
 * O estado dos gatilhos nesta máquina, na pasta privada (fora do git): de cada um (pela pasta do
 * projeto e o slug), o último horário já tratado (disparado, pulado ou o de quando ele foi ligado) e
 * as últimas execuções.
 */
export const triggerStateFileSchema = z.strictObject({
  version: z.literal(1),
  triggers: z.record(
    z.string(),
    z.strictObject({ handled: z.string(), runs: z.array(triggerRunSchema) }),
  ),
});

export type TriggerFile = z.infer<typeof triggerFileSchema>;
export type TriggerRun = z.infer<typeof triggerRunSchema>;
export type Trigger = z.infer<typeof triggerSchema>;
export type BrokenTrigger = z.infer<typeof brokenTriggerSchema>;
export type TriggerStateFile = z.infer<typeof triggerStateFileSchema>;

/** Os arquivos salvos deste domínio, cada um com as migrações das versões de antes (nenhuma ainda). */
export const triggerStateFileStored = storedFile(triggerStateFileSchema, 1, {});
