import { useState } from 'react';
import { slugify } from '../../../../../shared/kernel/slug';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import {
  harnessEffortOf,
  type HarnessDescriptor,
} from '../../../../../shared/schemas/harness.schema';
import type { McpAccess } from '../../../../../shared/schemas/mcp.schema';
import {
  STAR_NAMES,
  SUGGESTED_AGENT_ICONS,
  starColorSchema,
  type StarColor,
} from '../../../../../shared/schemas/star.schema';
import { useHarnesses } from '../../settings/hooks/use-harnesses.hook';
import { usePermissions, type PermissionsEditor } from './use-permissions.hook';

type Runtime = Agent['runtime'];

/** Um modelo oferecido, com o harness que o roda. */
interface Model {
  readonly id: string;
  readonly name: string;
  readonly provider: string;
}

/** O que o diálogo de criação junta, campo a campo. */
interface Draft {
  /** Vazio quando todas as estrelas do catálogo já têm um agente. */
  readonly codename: string;
  readonly name: string;
  /** Uma linha sobre o que ele faz (o cartão da galeria a mostra no lugar do começo do prompt). */
  readonly description: string;
  /** O ícone do agente (um do Lucide, em kebab-case). */
  readonly icon: string;
  readonly color: StarColor;
  readonly prompt: string;
  /** O modelo escolhido (vazio: o padrão do primeiro harness oferecido). */
  readonly model: string;
  readonly effort: string;
  /** Os servidores MCP (da conta do agente) que ele pode usar, e quais ferramentas de cada um. */
  readonly mcp: readonly McpAccess[];
  /** Se ele pode pedir aprovações à pessoa também como tarefa delegada num projeto. */
  readonly requestApproval: boolean;
}

type Editable = Pick<
  Draft,
  'name' | 'description' | 'icon' | 'color' | 'prompt' | 'effort' | 'mcp' | 'requestApproval'
>;

export interface DraftEditor {
  readonly draft: Draft;
  /** Os modelos dos harnesses com conta conectada (nenhum, sem conta). */
  readonly models: readonly Model[];
  /** Os harnesses desses modelos, na ordem do servidor. */
  readonly harnesses: readonly HarnessDescriptor[];
  /** Todos os harnesses que o servidor tem, com conta ou sem (nenhum, enquanto chegam). */
  readonly known: readonly HarnessDescriptor[];
  /** O harness do modelo escolhido (nenhum, sem modelo). */
  readonly harness: HarnessDescriptor | undefined;
  /** Os esforços que o harness do modelo escolhido aceita. */
  readonly efforts: readonly string[];
  readonly change: (patch: Partial<Editable>) => void;
  /** Troca o modelo; o esforço que o novo não aceita volta para o padrão, e outro harness limpa os MCPs. */
  readonly chooseModel: (id: string) => void;
  /** Troca o esforço, se o modelo escolhido o aceita. */
  readonly chooseEffort: (id: string) => void;
  /** Sorteia outro codinome livre. */
  readonly reroll: () => void;
  /**
   * Recomeça do zero (outro agente): sorteia tudo de novo, entre as estrelas livres agora. Com os
   * agentes dados (os de outro projeto), as livres são as deles.
   */
  readonly restart: (others?: readonly Agent[]) => void;
  /** As permissões, na forma do harness do modelo escolhido. */
  readonly permissions: PermissionsEditor;
  /** Nada foi trocado desde o começo (ou desde o último `restart`). */
  readonly pristine: boolean;
  /** O agente pronto para gravar: com nome, codinome livre e um modelo de harness conectado. */
  readonly agent: Agent | undefined;
  /** Como ele vai rodar (modelo, esforço e permissões), já com um modelo de harness conectado. */
  readonly runtime: Runtime | undefined;
}

/** As estrelas que nenhum dos agentes usa (nem como codinome, nem como nome de arquivo). */
function freeOf(agents: readonly Agent[]): string[] {
  const taken = new Set(agents.flatMap((agent) => [agent.slug, slugify(agent.codename ?? '')]));
  return STAR_NAMES.filter((star) => !taken.has(slugify(star)));
}

/** Em outro espaço, o codinome sorteado pode já ter dono: vale então o primeiro livre. */
function codenameOf(drawn: string, free: readonly string[]): string {
  return free.find((star) => star === drawn) ?? free[0] ?? '';
}

function pick<T>(options: readonly T[], random: () => number): T | undefined {
  return options[Math.floor(random() * options.length)];
}

/** Os modelos dos harnesses, cada um com o harness dele. */
function modelsOf(harnesses: readonly HarnessDescriptor[]): Model[] {
  return harnesses.flatMap((harness) =>
    harness.models.map((model) => ({ ...model, provider: harness.id })),
  );
}

/** O modelo de um id; sem ele (ou vazio), o padrão do primeiro harness, senão o primeiro modelo. */
function modelOf(
  id: string,
  models: readonly Model[],
  harnesses: readonly HarnessDescriptor[],
): Model | undefined {
  return (
    models.find((model) => model.id === id) ??
    models.find((model) => model.id === harnesses[0]?.defaultModel) ??
    models[0]
  );
}

/** O esforço dado, se o harness o aceita; senão, o padrão dele. */
function effortIn(harness: HarnessDescriptor, effort: string): string {
  return harness.effort.options.includes(effort) ? effort : harness.effort.default;
}

function runtimeOf(
  model: Model,
  harness: HarnessDescriptor,
  effort: string,
  permissions: PermissionsEditor,
): Runtime {
  return {
    provider: harness.id,
    model: model.id,
    [harness.effort.key]: effortIn(harness, effort),
    ...permissions.grantedBy(harness),
  };
}

/**
 * O rascunho tem o que um agente pede: um nome e, num agente novo, um codinome livre (editando, o
 * codinome não muda, e um agente escrito à mão pode não ter).
 */
function ready(draft: Draft, from: Agent | undefined): boolean {
  return (from !== undefined || draft.codename !== '') && draft.name.trim() !== '';
}

/**
 * O agente do rascunho: um novo, ou o editado com o que mudou (o resto dele, como evals, fica). A
 * opção de pedir aprovações só vai ao arquivo ligada; desligada, a chave sai.
 */
function agentOf(draft: Draft, runtime: Runtime, from: Agent | undefined): Agent {
  const { mcp: _mcp, requestApproval: _requestApproval, ...kept } = from ?? { mcp: undefined };
  const mcp = draft.mcp.length === 0 ? {} : { mcp: [...draft.mcp] };
  const requestApproval = draft.requestApproval ? { requestApproval: true } : {};
  const codename = from ? from.codename : draft.codename;
  return {
    ...kept,
    slug: from ? from.slug : slugify(draft.codename),
    name: draft.name.trim(),
    description: draft.description.trim(),
    ...(codename === undefined ? {} : { codename }),
    avatar: { icon: draft.icon, color: draft.color },
    runtime,
    systemPrompt: draft.prompt.trim(),
    ...mcp,
    ...requestApproval,
  };
}

/** O rascunho de um agente que existe: o que ele tem; o esforço vem do runtime, com o harness. */
function seededOf(agent: Agent): Draft {
  return {
    codename: agent.codename ?? '',
    name: agent.name,
    description: agent.description,
    icon: agent.avatar?.icon ?? 'bot',
    color: agent.avatar?.color ?? 'yellow',
    prompt: agent.systemPrompt,
    model: agent.runtime.model,
    effort: '',
    mcp: agent.mcp ?? [],
    requestApproval: agent.requestApproval === true,
  };
}

/** Um rascunho novo: codinome, ícone e cor sorteados, sem nome nem prompt, no modelo padrão. */
function fresh(free: readonly string[], random: () => number): Draft {
  return {
    codename: pick(free, random) ?? '',
    name: '',
    description: '',
    icon: pick(SUGGESTED_AGENT_ICONS, random) ?? 'bot',
    color: pick(starColorSchema.options, random) ?? 'yellow',
    prompt: '',
    model: '',
    effort: 'high',
    mcp: [],
    requestApproval: false,
  };
}

/** O agente do rascunho, quando ele está pronto e tem um runtime; senão, nenhum. */
function finished(
  shown: Draft,
  runtime: Runtime | undefined,
  from: Agent | undefined,
): Agent | undefined {
  return runtime && ready(shown, from) ? agentOf(shown, runtime, from) : undefined;
}

/** Os harnesses oferecidos (só os dados, se houver lista), os modelos deles e o escolhido. */
function offeredOf(
  all: readonly HarnessDescriptor[],
  providers: readonly string[] | undefined,
  model: string,
): {
  readonly harnesses: readonly HarnessDescriptor[];
  readonly models: readonly Model[];
  readonly chosen: Model | undefined;
  readonly harness: HarnessDescriptor | undefined;
} {
  const harnesses = providers ? all.filter((harness) => providers.includes(harness.id)) : all;
  const models = modelsOf(harnesses);
  const chosen = modelOf(model, models, harnesses);
  return {
    harnesses,
    models,
    chosen,
    harness: harnesses.find((one) => one.id === chosen?.provider),
  };
}

/** Como ele vai rodar, com um modelo de um harness oferecido; sem os dois, nada. */
function runningOf(
  chosen: Model | undefined,
  harness: HarnessDescriptor | undefined,
  effort: string,
  permissions: PermissionsEditor,
): Runtime | undefined {
  return chosen && harness ? runtimeOf(chosen, harness, effort, permissions) : undefined;
}

/** O esforço do rascunho; editando, o vazio é o que o agente tem, na escala do harness dele. */
function effortShown(
  draft: Draft,
  from: Agent | undefined,
  harness: HarnessDescriptor | undefined,
): string {
  if (draft.effort !== '' || !from || !harness) return draft.effort;
  return harnessEffortOf(harness, from.runtime);
}

/**
 * Editando, um modelo que o app não conhece (escrito à mão) fica como está, com o runtime dele, até a
 * pessoa escolher outro. Sem os modelos (os harnesses ainda chegando), nada a dizer.
 */
function keptOf(
  from: Agent | undefined,
  draft: Draft,
  all: readonly HarnessDescriptor[],
  models: readonly Model[],
): Runtime | undefined {
  if (!from || all.length === 0 || draft.model !== from.runtime.model) return undefined;
  return models.some((model) => model.id === draft.model) ? undefined : from.runtime;
}

/**
 * O rascunho de um agente novo: um codinome sorteado entre as estrelas que nenhum agente usa (nem
 * como codinome, nem como nome de arquivo), um ícone e uma cor sorteados, e o modelo padrão. Só os
 * modelos dos harnesses dados (os que têm conta conectada; sem a lista, todos) entram; sem nenhum,
 * não há agente. Com `from`, o rascunho edita esse agente: começa no que ele tem (modelo, esforço,
 * permissões, MCPs), mantém o nome do arquivo e o codinome, e `restart` volta a ele.
 */
export function useDraft(
  agents: readonly Agent[],
  random: () => number = Math.random,
  providers?: readonly string[],
  from?: Agent,
): DraftEditor {
  const free = freeOf(agents);
  const [seeded, setSeeded] = useState<Draft>(() => (from ? seededOf(from) : fresh(free, random)));
  const [draft, setDraft] = useState<Draft>(seeded);
  const all = useHarnesses();
  const permissions = usePermissions(from?.runtime, all);
  const { harnesses, models, chosen, harness } = offeredOf(all, providers, draft.model);
  const codename = from ? draft.codename : codenameOf(draft.codename, free);
  const effort = effortShown(draft, from, harness);
  const shown = { ...draft, codename, effort, model: chosen?.id ?? draft.model };
  const runtime =
    keptOf(from, draft, all, models) ?? runningOf(chosen, harness, effort, permissions);
  return {
    draft: shown,
    models,
    harnesses,
    known: all,
    harness,
    efforts: harness?.effort.options ?? [],
    change: (patch) => setDraft((current) => ({ ...current, ...patch })),
    chooseModel: (id) => {
      const next = models.find((model) => model.id === id);
      const target = harnesses.find((one) => one.id === next?.provider);
      if (!next || !target) return;
      setDraft((current) => {
        // O esforço do rascunho de agora (uma troca feita logo antes vale), não o desta renderização.
        const kept = effortShown(current, from, harness);
        return {
          ...current,
          model: id,
          effort: target.effort.options.includes(kept) ? kept : target.effort.default,
          mcp:
            next.provider === modelOf(current.model, models, harnesses)?.provider
              ? current.mcp
              : [],
        };
      });
    },
    chooseEffort: (id) => {
      if (harness?.effort.options.includes(id)) setDraft((current) => ({ ...current, effort: id }));
    },
    reroll: () => {
      if (from) return;
      const others = free.filter((star) => star !== codename);
      const next = pick(others, random);
      if (next) setDraft((current) => ({ ...current, codename: next }));
    },
    restart: (others) => {
      const next = from ? seededOf(from) : fresh(others ? freeOf(others) : free, random);
      setSeeded(next);
      setDraft(next);
      permissions.reset();
    },
    permissions,
    pristine: draft === seeded && permissions.pristine,
    agent: finished(shown, runtime, from),
    runtime,
  };
}
