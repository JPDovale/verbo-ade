import { useState } from 'react';
import { slugify } from '../../../../../shared/kernel/slug';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { HarnessDescriptor } from '../../../../../shared/schemas/harness.schema';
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
  /** O ícone do agente (um do Lucide, em kebab-case). */
  readonly icon: string;
  readonly color: StarColor;
  readonly prompt: string;
  /** O modelo escolhido (vazio: o padrão do primeiro harness oferecido). */
  readonly model: string;
  readonly effort: string;
  /** Os servidores MCP (da conta do agente) que ele pode usar, e quais ferramentas de cada um. */
  readonly mcp: readonly McpAccess[];
}

type Editable = Pick<Draft, 'name' | 'icon' | 'color' | 'prompt' | 'effort' | 'mcp'>;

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

/** O rascunho tem o que um agente pede: um codinome livre e um nome. */
function ready(draft: Draft): boolean {
  return draft.codename !== '' && draft.name.trim() !== '';
}

function agentOf(draft: Draft, runtime: Runtime): Agent {
  const mcp = draft.mcp.length === 0 ? {} : { mcp: [...draft.mcp] };
  return {
    slug: slugify(draft.codename),
    name: draft.name.trim(),
    description: '',
    codename: draft.codename,
    avatar: { icon: draft.icon, color: draft.color },
    runtime,
    systemPrompt: draft.prompt.trim(),
    ...mcp,
  };
}

/** Um rascunho novo: codinome, ícone e cor sorteados, sem nome nem prompt, no modelo padrão. */
function fresh(free: readonly string[], random: () => number): Draft {
  return {
    codename: pick(free, random) ?? '',
    name: '',
    icon: pick(SUGGESTED_AGENT_ICONS, random) ?? 'bot',
    color: pick(starColorSchema.options, random) ?? 'yellow',
    prompt: '',
    model: '',
    effort: 'high',
    mcp: [],
  };
}

/** O agente do rascunho, quando ele está pronto e tem um runtime; senão, nenhum. */
function finished(shown: Draft, runtime: Runtime | undefined): Agent | undefined {
  return runtime && ready(shown) ? agentOf(shown, runtime) : undefined;
}

/**
 * O rascunho de um agente novo: um codinome sorteado entre as estrelas que nenhum agente usa (nem
 * como codinome, nem como nome de arquivo), um ícone e uma cor sorteados, e o modelo padrão. Só os
 * modelos dos harnesses dados (os que têm conta conectada; sem a lista, todos) entram; sem nenhum,
 * não há agente.
 */
export function useDraft(
  agents: readonly Agent[],
  random: () => number = Math.random,
  providers?: readonly string[],
): DraftEditor {
  const free = freeOf(agents);
  const [draft, setDraft] = useState<Draft>(() => fresh(free, random));
  const permissions = usePermissions();
  const all = useHarnesses();
  const harnesses = providers ? all.filter((harness) => providers.includes(harness.id)) : all;
  const models = modelsOf(harnesses);
  const chosen = modelOf(draft.model, models, harnesses);
  const harness = harnesses.find((one) => one.id === chosen?.provider);
  const codename = codenameOf(draft.codename, free);
  const shown = { ...draft, codename, model: chosen?.id ?? draft.model };
  const runtime = chosen && harness && runtimeOf(chosen, harness, draft.effort, permissions);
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
      setDraft((current) => ({
        ...current,
        model: id,
        effort: target.effort.options.includes(current.effort)
          ? current.effort
          : target.effort.default,
        mcp:
          next.provider === modelOf(current.model, models, harnesses)?.provider ? current.mcp : [],
      }));
    },
    chooseEffort: (id) => {
      if (harness?.effort.options.includes(id)) setDraft((current) => ({ ...current, effort: id }));
    },
    reroll: () => {
      const others = free.filter((star) => star !== codename);
      const next = pick(others, random);
      if (next) setDraft((current) => ({ ...current, codename: next }));
    },
    restart: (others) => {
      setDraft(fresh(others ? freeOf(others) : free, random));
      permissions.reset();
    },
    permissions,
    agent: finished(shown, runtime),
    runtime,
  };
}
