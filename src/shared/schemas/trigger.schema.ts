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

/** O que todo gatilho tem: o nome e o agente do projeto que roda a cada disparo. */
const triggerCommon = {
  name: z.string().trim().min(1),
  agent: slugSchema,
};

/** Um gatilho de horário: o cron, na hora de parede do fuso. */
export const scheduleFileSchema = z.strictObject({
  ...triggerCommon,
  cron: cronSchema,
  timezone: timezoneSchema,
});

/**
 * Um gatilho dos pull requests abertos no repositório do projeto: o agente revisa um de cada vez,
 * do mais antigo para o mais novo. O da vez é o mais antigo aberto; o seguinte só entra depois que
 * ele sai (merge ou fechado), porque um depende do merge do outro. Só as contas da hospedagem de
 * `reviewers` (os logins) revisam, aprovam e fazem o merge: a fila só anda numa máquina com uma delas
 * conectada, e é com ela que o agente publica a revisão. Com `bases`, só entram os que vão para uma
 * dessas branches (`features`); um que vai para outra (`dev`) fica para uma pessoa revisar.
 */
export const pullsFileSchema = z.strictObject({
  ...triggerCommon,
  on: z.literal('pull-requests'),
  reviewers: z.array(z.string().trim().min(1)).min(1, 'Diga ao menos uma conta que revisa.'),
  /** As branches de destino que o agente revisa, pelo nome exato (sem o campo: todas). */
  bases: z
    .array(z.string().trim().min(1))
    .min(1, 'Diga ao menos uma branch, ou tire o campo.')
    .optional(),
});

/**
 * Um gatilho do projeto, em `.verbo/triggers/<slug>.yaml`, versionado com ele: quando ele dispara (um
 * horário do cron ou a fila dos pull requests) e o agente do projeto que roda a cada disparo, com as
 * instruções dele. Se ele dispara nesta máquina é escolha de cada pessoa (`triggers` em
 * `.verbo/people/`).
 */
export const triggerFileSchema = z.union([scheduleFileSchema, pullsFileSchema]);

/** Um pull request que uma execução revisa: o número, o título, o link e o commit revisado. */
const triggerPullSchema = z.strictObject({
  number: z.number().int().positive(),
  title: z.string(),
  url: z.string(),
  commit: z.string(),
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
  /** O pull request da execução (num gatilho dos pull requests). */
  pull: triggerPullSchema.optional(),
});

/**
 * O que a interface mostra de um gatilho, além do arquivo: se ele dispara nesta máquina, se está
 * ligado para a pessoa e as execuções.
 */
const triggerShown = {
  project: projectPathSchema,
  slug: slugSchema,
  /** Dispara nesta máquina: ligado para a pessoa e nesta máquina. */
  armed: z.boolean(),
  /**
   * Ligado para a pessoa (no arquivo dela em `.verbo/people/`), em qualquer máquina. Um servidor de
   * versão anterior não o manda: sem ele, vale o `armed`.
   */
  person: z.boolean().optional(),
  /** O próximo horário do cron (ligado ou não), em ISO 8601; `null` se não há outro (ou não é de horário). */
  next: z.string().nullable(),
  /** A última execução ainda está rodando: o próximo disparo só sai depois que ela acaba. */
  running: z.boolean(),
  /** As últimas execuções nesta máquina, da mais nova para a mais antiga. */
  runs: z.array(triggerRunSchema),
};

/** Um gatilho do projeto como a interface o mostra: o arquivo, se ele dispara para a pessoa e as execuções. */
export const triggerSchema = z.union([
  scheduleFileSchema.extend(triggerShown),
  pullsFileSchema.extend(triggerShown),
]);

/** Um arquivo de gatilho que não se lê: o projeto, o caminho na raiz dele e o problema. */
export const brokenTriggerSchema = z.strictObject({
  project: projectPathSchema,
  path: z.string(),
  message: z.string(),
});

/**
 * O estado dos gatilhos nesta máquina, na pasta privada (fora do git): de cada um (pela pasta do
 * projeto e o slug), se ele está ligado nesta máquina (a porta da máquina; a da pessoa é o arquivo
 * dela), o último horário já tratado (disparado, pulado ou o de quando ele foi ligado) e as últimas
 * execuções. Um gatilho sem entrada está desligado nesta máquina.
 */
const triggerStateFileSchema = z.strictObject({
  version: z.literal(2),
  triggers: z.record(
    z.string(),
    z.strictObject({
      armed: z.boolean(),
      handled: z.string(),
      runs: z.array(triggerRunSchema),
    }),
  ),
});

/** Onde desligar um gatilho: só nesta máquina, ou para a pessoa (em todas as máquinas). */
export const armScopeSchema = z.enum(['machine', 'person']);

export type TriggerFile = z.infer<typeof triggerFileSchema>;
export type ScheduleFile = z.infer<typeof scheduleFileSchema>;
export type TriggerRun = z.infer<typeof triggerRunSchema>;
export type Trigger = z.infer<typeof triggerSchema>;
export type BrokenTrigger = z.infer<typeof brokenTriggerSchema>;
export type TriggerStateFile = z.infer<typeof triggerStateFileSchema>;
export type ArmScope = z.infer<typeof armScopeSchema>;

/** Se o gatilho é de horário (um cron), e não da fila dos pull requests. */
export function isScheduled<T extends TriggerFile>(file: T): file is Extract<T, ScheduleFile> {
  return !('on' in file);
}

/** As entradas do estado da versão 1, cada uma com a porta da máquina ligada (o que não é entrada fica). */
function armedAll(triggers: unknown): unknown {
  if (typeof triggers !== 'object' || triggers === null || Array.isArray(triggers)) return triggers;
  return Object.fromEntries(
    Object.entries(triggers).map(([key, entry]: [string, unknown]) => [
      key,
      typeof entry === 'object' && entry !== null && !Array.isArray(entry)
        ? { ...entry, armed: true }
        : entry,
    ]),
  );
}

/**
 * Os arquivos salvos deste domínio, cada um com as migrações das versões de antes. Na versão 2, a
 * porta da máquina fica ligada em todo gatilho que já tinha estado aqui: a atualização liga a máquina
 * só onde ele já tinha estado, e ele só dispara se também estiver ligado para a pessoa.
 */
export const triggerStateFileStored = storedFile(triggerStateFileSchema, 2, {
  1: (data) => ({ ...data, triggers: armedAll(data['triggers']) }),
});
