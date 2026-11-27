import { useState } from 'react';
import { slugify } from '../../../../../shared/kernel/slug';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import {
  STAR_NAMES,
  starColorSchema,
  starShapeSchema,
  type StarColor,
  type StarShape,
} from '../../../../../shared/schemas/star.schema';
import type { PermissionsEditor } from './use-permissions.hook';
import { useRuntime, type RuntimeEditor } from './use-runtime.hook';

type Effort = RuntimeEditor['draft']['effort'];

/** O que o diálogo de criação junta, campo a campo. */
interface Draft {
  /** Vazio quando todas as estrelas do catálogo já têm um agente. */
  readonly codename: string;
  readonly name: string;
  readonly shape: StarShape;
  readonly color: StarColor;
  readonly prompt: string;
  readonly model: string;
  readonly effort: Effort;
}

/** O que o rascunho guarda; o modelo, o esforço e as permissões ficam no `useRuntime`. */
type Look = Omit<Draft, 'model' | 'effort'>;

type Editable = Pick<Draft, 'name' | 'shape' | 'color' | 'prompt'>;

export interface DraftEditor {
  readonly draft: Draft;
  readonly models: RuntimeEditor['models'];
  /** Os esforços que o modelo escolhido aceita. */
  readonly efforts: readonly Effort[];
  readonly change: (patch: Partial<Editable>) => void;
  /** Troca o modelo; o esforço que o novo não aceita volta para o médio. */
  readonly chooseModel: (id: string) => void;
  /** Troca o esforço, se o modelo escolhido o aceita. */
  readonly chooseEffort: (id: string) => void;
  /** Sorteia outro codinome livre. */
  readonly reroll: () => void;
  /** Recomeça do zero (outro agente): sorteia tudo de novo, entre as estrelas livres agora. */
  readonly restart: () => void;
  /** As permissões, na forma do provedor do modelo escolhido. */
  readonly permissions: PermissionsEditor;
  /** O agente pronto para gravar, ou nada sem codinome livre. */
  readonly agent: Agent | undefined;
}

function pick<T>(options: readonly T[], random: () => number): T | undefined {
  return options[Math.floor(random() * options.length)];
}

function agentOf(draft: Look, runtime: RuntimeEditor['runtime']): Agent {
  return {
    slug: slugify(draft.codename),
    name: draft.name.trim() || draft.codename,
    description: '',
    codename: draft.codename,
    avatar: { shape: draft.shape, color: draft.color },
    runtime,
    systemPrompt: draft.prompt.trim(),
  };
}

/** Um rascunho novo: codinome, corpo e cor sorteados, sem nome nem prompt. */
function fresh(free: readonly string[], random: () => number): Look {
  return {
    codename: pick(free, random) ?? '',
    name: '',
    shape: pick(starShapeSchema.options, random) ?? 'classic',
    color: pick(starColorSchema.options, random) ?? 'yellow',
    prompt: '',
  };
}

/**
 * O rascunho de um agente novo: um codinome sorteado entre as estrelas que nenhum agente usa (nem
 * como codinome, nem como nome de arquivo), um corpo e uma cor sorteados, e o modelo padrão.
 */
export function useDraft(
  agents: readonly Agent[],
  random: () => number = Math.random,
): DraftEditor {
  const taken = new Set(agents.flatMap((agent) => [agent.slug, slugify(agent.codename ?? '')]));
  const free = STAR_NAMES.filter((star) => !taken.has(slugify(star)));
  const [look, setLook] = useState<Look>(() => fresh(free, random));
  const runtime = useRuntime();
  return {
    draft: { ...look, ...runtime.draft },
    models: runtime.models,
    efforts: runtime.efforts,
    change: (patch) => setLook((current) => ({ ...current, ...patch })),
    chooseModel: runtime.chooseModel,
    chooseEffort: runtime.chooseEffort,
    reroll: () => {
      const others = free.filter((star) => star !== look.codename);
      const next = pick(others, random);
      if (next) setLook((current) => ({ ...current, codename: next }));
    },
    restart: () => {
      setLook(fresh(free, random));
      runtime.reset();
    },
    permissions: runtime.permissions,
    agent: look.codename === '' ? undefined : agentOf(look, runtime.runtime),
  };
}
