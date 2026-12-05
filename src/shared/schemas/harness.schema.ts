import { z } from 'zod';

/**
 * O id de um harness de agentes: aberto aqui (um texto em kebab-case), validado contra o registro de
 * adapters que a montagem monta. É o que os arquivos guardam (o `provider` de um runtime, de uma conta).
 */
export const harnessIdSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use o id de um harness, em kebab-case.');

/** Um valor de uma escolha do runtime: uma das opções, ligado ou desligado, ou uma lista de ferramentas. */
const runtimeValueSchema = z.union([z.string(), z.boolean(), z.array(z.string().min(1))]);

/**
 * Como algo roda num harness (um agente, um chat): o harness, o modelo e as escolhas dele (o esforço,
 * as permissões), cada uma na chave que o descritor do harness diz. O formato de cada harness é o do
 * adapter dele, que valida o resto quando roda.
 */
export const runtimeSchema = z
  .object({ provider: harnessIdSchema, model: z.string().min(1) })
  .catchall(runtimeValueSchema);

/** O esforço na escala comum aos harnesses: o de um subagente, que cada harness traduz para o dele. */
export const effortSchema = z.enum(['low', 'medium', 'high', 'xhigh', 'max']);

/**
 * Quão livre um runtime roda, na escala comum aos harnesses, do mais preso ao mais livre: só planeja,
 * pergunta antes de agir, aceita edições, age sem perguntar, ou sem limite nenhum. É a tradução das
 * permissões de um harness para outro (a de um subagente noutro harness).
 */
export const autonomySchema = z.enum(['plan', 'ask', 'edits', 'auto', 'full']);

const keySchema = z.string().min(1);

/**
 * Uma escolha do runtime de um harness: a chave dela no runtime, as opções, a de quem não escolhe e se
 * a caixa de mensagem de um chat a mostra (além da criação de um agente). Uma escolha `switch` é
 * ligada ou desligada (`on`/`off`), e o runtime a guarda como booleano.
 */
const settingSchema = z.strictObject({
  key: keySchema,
  kind: z.enum(['choice', 'switch']),
  options: z.array(keySchema).min(1),
  default: keySchema,
  composer: z.boolean(),
});

/**
 * Um nível de autonomia num harness: as escolhas que o runtime traduzido recebe (a primeira entrada de
 * cada nível) e as que reconhecem o nível num runtime (`match`, cada chave com os valores aceitos; sem
 * ele, as próprias escolhas). O nível de um runtime é o da primeira entrada que casa.
 */
const autonomyLevelSchema = z.strictObject({
  level: autonomySchema,
  settings: z.record(keySchema, keySchema),
  match: z.record(keySchema, z.array(keySchema)).optional(),
});

/**
 * O que um adapter de harness declara de si: o id que os arquivos guardam, o nome, os modelos (e o de
 * quem não escolhe), o esforço e as escolhas de permissão com as chaves do runtime, as ferramentas que
 * um agente pode liberar ou bloquear uma a uma, os nomes da ferramenta de shell nos eventos, se ele
 * roda os agentes de uma sala como subagentes próprios e como as permissões dele se traduzem.
 */
export const harnessDescriptorSchema = z.strictObject({
  id: harnessIdSchema,
  label: z.string().min(1),
  models: z.array(z.strictObject({ id: keySchema, name: z.string().min(1) })).min(1),
  defaultModel: keySchema,
  effort: z.strictObject({
    key: keySchema,
    options: z.array(keySchema).min(1),
    default: keySchema,
  }),
  settings: z.array(settingSchema),
  rules: z
    .strictObject({ allow: keySchema, deny: keySchema, tools: z.array(keySchema) })
    .optional(),
  shell: z.array(keySchema),
  crew: z.boolean(),
  autonomy: z.array(autonomyLevelSchema).min(1),
});

export type Runtime = z.infer<typeof runtimeSchema>;
export type HarnessDescriptor = z.infer<typeof harnessDescriptorSchema>;
export type HarnessSetting = HarnessDescriptor['settings'][number];
export type Effort = z.infer<typeof effortSchema>;
export type Autonomy = z.infer<typeof autonomySchema>;

/** O valor de uma escolha num runtime, como texto: `on`/`off` numa escolha ligada ou desligada. */
export function settingOf(runtime: Runtime, setting: HarnessSetting): string {
  const value = runtime[setting.key];
  if (setting.kind === 'switch') return value === true ? 'on' : 'off';
  return typeof value === 'string' && setting.options.includes(value) ? value : setting.default;
}

/** O valor de uma escolha como o runtime o guarda: booleano numa escolha ligada ou desligada. */
export function stored(setting: HarnessSetting, value: string): string | boolean {
  if (setting.kind === 'switch') return value === 'on';
  return setting.options.includes(value) ? value : setting.default;
}

/** O esforço de um runtime, na escala do harness dele (o padrão dele, sem um válido). */
export function harnessEffortOf(descriptor: HarnessDescriptor, runtime: Runtime): string {
  const value = runtime[descriptor.effort.key];
  return typeof value === 'string' && descriptor.effort.options.includes(value)
    ? value
    : descriptor.effort.default;
}

/** O esforço de um runtime na chave do harness dele, entre os registrados (nenhum: null). */
export function registeredEffortOf(
  harnesses: readonly HarnessDescriptor[],
  runtime: Runtime,
): string | null {
  const harness = harnesses.find((one) => one.id === runtime.provider);
  return harness ? harnessEffortOf(harness, runtime) : null;
}

/** O esforço de um runtime na escala comum: o que fica abaixo dela (um `minimal`) vira o mais baixo. */
export function effortOf(descriptor: HarnessDescriptor, runtime: Runtime): Effort {
  const parsed = effortSchema.safeParse(harnessEffortOf(descriptor, runtime));
  return parsed.success ? parsed.data : 'low';
}

/** Um runtime casa com as escolhas: cada chave com um dos valores aceitos. */
function matches(
  descriptor: HarnessDescriptor,
  runtime: Runtime,
  wanted: Readonly<Record<string, readonly string[]>>,
): boolean {
  return Object.entries(wanted).every(([key, values]) => {
    const setting = descriptor.settings.find((one) => one.key === key);
    return setting !== undefined && values.includes(settingOf(runtime, setting));
  });
}

/** Quão livre um runtime roda: o nível da primeira entrada de autonomia do harness que casa com ele. */
export function autonomyOf(descriptor: HarnessDescriptor, runtime: Runtime): Autonomy {
  const found = descriptor.autonomy.find((entry) => {
    const wanted =
      entry.match ??
      Object.fromEntries(Object.entries(entry.settings).map(([key, value]) => [key, [value]]));
    return matches(descriptor, runtime, wanted);
  });
  return found?.level ?? 'ask';
}

/** O esforço dado, se o harness o aceita; senão, o padrão dele. */
function effortIn(descriptor: HarnessDescriptor, effort: string): string {
  return descriptor.effort.options.includes(effort) ? effort : descriptor.effort.default;
}

/**
 * Um runtime do harness com o modelo, o esforço e a autonomia dados (a tradução de um runtime de outro
 * harness): as escolhas da autonomia (ou, sem ela no harness, as do nível mais preso) e nenhuma
 * ferramenta liberada nem bloqueada.
 */
export function translate(
  descriptor: HarnessDescriptor,
  choice: { readonly model: string; readonly effort: Effort; readonly autonomy: Autonomy },
): Runtime {
  const levels = autonomySchema.options;
  const entry =
    descriptor.autonomy.find((one) => one.level === choice.autonomy) ??
    descriptor.autonomy.toSorted((a, b) => levels.indexOf(a.level) - levels.indexOf(b.level))[0];
  const rules = descriptor.rules
    ? { [descriptor.rules.allow]: [], [descriptor.rules.deny]: [] }
    : {};
  return {
    provider: descriptor.id,
    model: choice.model,
    [descriptor.effort.key]: effortIn(descriptor, choice.effort),
    ...entry?.settings,
    ...rules,
  };
}

/** O mesmo runtime noutro modelo e esforço, com as mesmas permissões. */
export function retune(
  descriptor: HarnessDescriptor,
  runtime: Runtime,
  choice: { readonly model: string; readonly effort: string },
): Runtime {
  return {
    ...runtime,
    model: choice.model,
    [descriptor.effort.key]: effortIn(descriptor, choice.effort),
  };
}

/** O que um runtime tem de errado para o harness dele (nada: undefined). */
export function misfit(descriptor: HarnessDescriptor, runtime: Runtime): string | undefined {
  if (runtime.provider !== descriptor.id) return `O runtime é do ${runtime.provider}.`;
  const known = new Set([
    'provider',
    'model',
    descriptor.effort.key,
    ...descriptor.settings.map((setting) => setting.key),
    ...(descriptor.rules ? [descriptor.rules.allow, descriptor.rules.deny] : []),
  ]);
  const stray = Object.keys(runtime).find((key) => !known.has(key));
  if (stray !== undefined) return `${stray} não é uma escolha do ${descriptor.label}.`;
  const effort = runtime[descriptor.effort.key];
  if (typeof effort !== 'string' || !descriptor.effort.options.includes(effort))
    return `O esforço (${descriptor.effort.key}) do ${descriptor.label} é um de: ${descriptor.effort.options.join(', ')}.`;
  const wrong = descriptor.settings.find((setting) => {
    const value = runtime[setting.key];
    if (setting.kind === 'switch') return value !== undefined && typeof value !== 'boolean';
    return value !== undefined && (typeof value !== 'string' || !setting.options.includes(value));
  });
  if (wrong)
    return `${wrong.key} no ${descriptor.label} é ${wrong.kind === 'switch' ? 'true ou false' : `um de: ${wrong.options.join(', ')}`}.`;
  return undefined;
}

/** O que um runtime tem de errado entre os harnesses registrados (nada: undefined). */
export function unfit(
  harnesses: readonly HarnessDescriptor[],
  runtime: Runtime,
): string | undefined {
  const harness = harnesses.find((one) => one.id === runtime.provider);
  return harness
    ? misfit(harness, runtime)
    : `Nenhum harness registrado tem o id ${runtime.provider}.`;
}

/**
 * O que as escolhas da caixa de mensagem têm de errado entre os harnesses registrados (nada:
 * undefined): o esforço tem de ser um que algum harness aceita, e cada aprovação, uma escolha que
 * algum deles mostra na caixa, com um dos valores dela.
 */
export function composerMisfit(
  harnesses: readonly HarnessDescriptor[],
  choices: Readonly<Record<string, string | undefined>>,
): string | undefined {
  const efforts = new Set(harnesses.flatMap((harness) => harness.effort.options));
  const shown = harnesses.flatMap((harness) => harness.settings.filter((one) => one.composer));
  return Object.entries(choices).flatMap(([key, value]) => {
    if (value === undefined || key === 'model' || key === 'account') return [];
    if (key === 'effort')
      return efforts.has(value) ? [] : [`O esforço ${value} não é de nenhum harness registrado.`];
    const settings = shown.filter((setting) => setting.key === key);
    if (settings.length === 0) return [`${key} não é uma escolha de nenhum harness registrado.`];
    return settings.some((setting) => setting.options.includes(value))
      ? []
      : [`${value} não é uma opção de ${key}.`];
  })[0];
}
