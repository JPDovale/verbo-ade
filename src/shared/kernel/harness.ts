/**
 * Os harnesses de agentes pelo que cada adapter declara de si (o descritor): ler e gravar as escolhas
 * de um runtime, o esforço e a autonomia numa escala comum, traduzir um runtime para outro harness e
 * dizer o que um runtime tem de errado. Nada aqui conhece um harness pelo nome: tudo vem do descritor.
 * Os schemas que validam estas formas ficam em `schemas/harness.schema.ts`.
 */

/** O esforço na escala comum aos harnesses: o de um subagente, que cada harness traduz para o dele. */
export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;

/**
 * Quão livre um runtime roda, na escala comum aos harnesses, do mais preso ao mais livre: só planeja,
 * pergunta antes de agir, aceita edições, age sem perguntar, ou sem limite nenhum.
 */
export const AUTONOMIES = ['plan', 'ask', 'edits', 'auto', 'full'] as const;

export type Effort = (typeof EFFORTS)[number];
export type Autonomy = (typeof AUTONOMIES)[number];

/** Um valor de uma escolha do runtime: uma das opções, ligado ou desligado, ou uma lista de ferramentas. */
type RuntimeValue = string | boolean | string[];

/** Como algo roda num harness: o harness, o modelo e as escolhas dele, nas chaves do descritor. */
export type Runtime = { provider: string; model: string } & { [key: string]: RuntimeValue };

/** Uma escolha do runtime de um harness (`switch`: ligada ou desligada, guardada como booleano). */
export interface HarnessSetting {
  key: string;
  kind: 'choice' | 'switch';
  options: string[];
  default: string;
  composer: boolean;
}

/** Um nível de autonomia num harness: as escolhas que ele dá e as que o reconhecem num runtime. */
interface AutonomyLevel {
  level: Autonomy;
  settings: Record<string, string>;
  match?: Record<string, string[]> | undefined;
}

/** O que um adapter de harness declara de si. */
export interface HarnessDescriptor {
  id: string;
  label: string;
  models: { id: string; name: string }[];
  defaultModel: string;
  effort: { key: string; options: string[]; default: string };
  settings: HarnessSetting[];
  rules?: { allow: string; deny: string; tools: string[] } | undefined;
  shell: string[];
  crew: boolean;
  autonomy: AutonomyLevel[];
}

/** Os modelos que um harness oferece (cada um com o id e o nome) e o de quem não escolhe. */
export type HarnessModels = Pick<HarnessDescriptor, 'models' | 'defaultModel'>;

/**
 * Os modelos como o harness os lista, sem repetir id (fica o primeiro), e o padrão: o primeiro dos
 * preferidos que está na lista, ou o primeiro dela. Nenhum, numa lista vazia.
 */
export function offeredModels(
  listed: readonly { readonly id: string; readonly name: string }[],
  preferred: readonly (string | undefined)[],
): HarnessModels | undefined {
  const models = listed
    .filter((model, index) => listed.findIndex((one) => one.id === model.id) === index)
    .map(({ id, name }) => ({ id, name }));
  const first = models[0];
  if (!first) return undefined;
  const fallback = preferred.find((id) => models.some((model) => model.id === id));
  return { models, defaultModel: fallback ?? first.id };
}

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

/** O esforço de um runtime na escala comum: o que fica abaixo dela (um `minimal`) vira o mais baixo. */
export function effortOf(descriptor: HarnessDescriptor, runtime: Runtime): Effort {
  const effort = harnessEffortOf(descriptor, runtime);
  return EFFORTS.find((one) => one === effort) ?? 'low';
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
  const levels: readonly string[] = AUTONOMIES;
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
function misfit(descriptor: HarnessDescriptor, runtime: Runtime): string | undefined {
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
