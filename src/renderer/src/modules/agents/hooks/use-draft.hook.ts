import { useState } from 'react';
import { slugify } from '../../../../../shared/kernel/slug';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { McpAccess } from '../../../../../shared/schemas/mcp.schema';
import {
  STAR_NAMES,
  starColorSchema,
  starShapeSchema,
  type StarColor,
  type StarShape,
} from '../../../../../shared/schemas/star.schema';
import { usePermissions, type PermissionsEditor } from './use-permissions.hook';

type Runtime = Agent['runtime'];
type ClaudeEffort = Extract<Runtime, { provider: 'claude-code' }>['effort'];
type CodexEffort = Extract<Runtime, { provider: 'codex' }>['reasoningEffort'];

/** Um modelo que o agente pode usar, e o harness que o roda. */
interface Model {
  readonly id: string;
  readonly name: string;
  readonly provider: Runtime['provider'];
}

const DEFAULT_MODEL: Model = { id: 'claude-opus-5-5', name: 'Opus 5.5', provider: 'claude-code' };

/** Os modelos oferecidos na criação: os do Claude Code e os do Codex. */
const MODELS: readonly Model[] = [
  { id: 'claude-fable-5-2', name: 'Fable 5.2', provider: 'claude-code' },
  DEFAULT_MODEL,
  { id: 'claude-sonnet-5-5', name: 'Sonnet 5.5', provider: 'claude-code' },
  { id: 'claude-haiku-5-5', name: 'Haiku 5.5', provider: 'claude-code' },
  { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol', provider: 'codex' },
  { id: 'gpt-6.2-astra', name: 'GPT-6.2 Astra', provider: 'codex' },
  { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra', provider: 'codex' },
  { id: 'gpt-6-luna', name: 'GPT-6 Luna', provider: 'codex' },
];

const CLAUDE_EFFORTS: readonly ClaudeEffort[] = ['low', 'medium', 'high', 'xhigh', 'max'];
const CODEX_EFFORTS: readonly CodexEffort[] = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
const EFFORTS = { 'claude-code': CLAUDE_EFFORTS, codex: CODEX_EFFORTS } as const;

/** O que o diálogo de criação junta, campo a campo. */
interface Draft {
  /** Vazio quando todas as estrelas do catálogo já têm um agente. */
  readonly codename: string;
  readonly name: string;
  readonly shape: StarShape;
  readonly color: StarColor;
  readonly prompt: string;
  readonly model: string;
  readonly effort: ClaudeEffort | CodexEffort;
  /** Os servidores MCP (da conta do agente) que ele pode usar, e quais ferramentas de cada um. */
  readonly mcp: readonly McpAccess[];
}

type Editable = Pick<Draft, 'name' | 'shape' | 'color' | 'prompt' | 'effort' | 'mcp'>;

export interface DraftEditor {
  readonly draft: Draft;
  readonly models: readonly Model[];
  /** Os modelos dos provedores com conta conectada (nenhum, sem conta). */
  readonly efforts: readonly (ClaudeEffort | CodexEffort)[];
  readonly change: (patch: Partial<Editable>) => void;
  /** Troca o modelo; o esforço que o novo não aceita volta para o médio, e outro provedor limpa os MCPs. */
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
  /** As permissões, na forma do provedor do modelo escolhido. */
  readonly permissions: PermissionsEditor;
  /** O agente pronto para gravar: com nome, codinome livre e um modelo de provedor conectado. */
  readonly agent: Agent | undefined;
  /** Como ele vai rodar (modelo, esforço e permissões), já com um modelo de provedor conectado. */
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

function modelOf(id: string): Model {
  return MODELS.find((model) => model.id === id) ?? DEFAULT_MODEL;
}

function runtimeOf(model: Model, effort: string, permissions: PermissionsEditor): Runtime {
  if (model.provider === 'codex')
    return {
      provider: 'codex',
      model: model.id,
      reasoningEffort: CODEX_EFFORTS.find((option) => option === effort) ?? 'medium',
      ...permissions.codex,
    };
  return {
    provider: 'claude-code',
    model: model.id,
    effort: CLAUDE_EFFORTS.find((option) => option === effort) ?? 'medium',
    ...permissions.claude,
  };
}

/** O rascunho tem o que um agente pede: um codinome livre e um nome. */
function ready(draft: Draft): boolean {
  return draft.codename !== '' && draft.name.trim() !== '';
}

/** O runtime do modelo escolhido; sem modelo (nenhum provedor conectado), nenhum. */
function runtimeFor(
  model: Model | undefined,
  effort: string,
  permissions: PermissionsEditor,
): Runtime | undefined {
  return model && runtimeOf(model, effort, permissions);
}

function agentOf(draft: Draft, permissions: PermissionsEditor): Agent {
  const mcp = draft.mcp.length === 0 ? {} : { mcp: [...draft.mcp] };
  return {
    slug: slugify(draft.codename),
    name: draft.name.trim(),
    description: '',
    codename: draft.codename,
    avatar: { shape: draft.shape, color: draft.color },
    runtime: runtimeOf(modelOf(draft.model), draft.effort, permissions),
    systemPrompt: draft.prompt.trim(),
    ...mcp,
  };
}

/** Um rascunho novo: codinome, corpo e cor sorteados, sem nome nem prompt, no modelo padrão. */
function fresh(free: readonly string[], random: () => number): Draft {
  return {
    codename: pick(free, random) ?? '',
    name: '',
    shape: pick(starShapeSchema.options, random) ?? 'classic',
    color: pick(starColorSchema.options, random) ?? 'yellow',
    prompt: '',
    model: DEFAULT_MODEL.id,
    effort: 'high',
    mcp: [],
  };
}

/**
 * O rascunho de um agente novo: um codinome sorteado entre as estrelas que nenhum agente usa (nem
 * como codinome, nem como nome de arquivo), um corpo e uma cor sorteados, e o modelo padrão. Só os
 * modelos dos provedores dados (os que têm conta conectada) entram; sem nenhum, não há agente.
 */
export function useDraft(
  agents: readonly Agent[],
  random: () => number = Math.random,
  providers: readonly Runtime['provider'][] = ['claude-code', 'codex'],
): DraftEditor {
  const free = freeOf(agents);
  const [draft, setDraft] = useState<Draft>(() => fresh(free, random));
  const permissions = usePermissions();
  const models = MODELS.filter((model) => providers.includes(model.provider));
  const chosen = models.find((model) => model.id === draft.model) ?? models[0];
  const provider = chosen?.provider ?? DEFAULT_MODEL.provider;
  const codename = codenameOf(draft.codename, free);
  const shown = { ...draft, codename, model: chosen?.id ?? draft.model };
  return {
    draft: shown,
    models,
    efforts: EFFORTS[provider],
    change: (patch) => setDraft((current) => ({ ...current, ...patch })),
    chooseModel: (id) =>
      models.some((model) => model.id === id) &&
      setDraft((current) => {
        const next = modelOf(id).provider;
        const efforts: readonly string[] = EFFORTS[next];
        return {
          ...current,
          model: id,
          effort: efforts.includes(current.effort) ? current.effort : 'medium',
          mcp: next === modelOf(current.model).provider ? current.mcp : [],
        };
      }),
    chooseEffort: (id) => {
      const effort = EFFORTS[provider].find((option) => option === id);
      if (effort) setDraft((current) => ({ ...current, effort }));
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
    agent: chosen && ready(shown) ? agentOf(shown, permissions) : undefined,
    runtime: runtimeFor(chosen, draft.effort, permissions),
  };
}
