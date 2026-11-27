import { useState } from 'react';
import type { Runtime } from '../../../../../shared/schemas/agent.schema';
import { usePermissions, type PermissionsEditor } from './use-permissions.hook';

type ClaudeEffort = Extract<Runtime, { provider: 'claude-code' }>['effort'];
type CodexEffort = Extract<Runtime, { provider: 'codex' }>['reasoningEffort'];
type Effort = ClaudeEffort | CodexEffort;

/** Um modelo oferecido, e o harness que o roda. */
interface Model {
  readonly id: string;
  readonly name: string;
  readonly provider: Runtime['provider'];
}

const DEFAULT_MODEL: Model = { id: 'claude-opus-5-5', name: 'Opus 5.5', provider: 'claude-code' };

/** Os modelos oferecidos: os do Claude Code e os do Codex. */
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

/** O modelo e o esforço escolhidos. */
interface Selection {
  readonly model: string;
  readonly effort: Effort;
}

const DEFAULTS: Selection = { model: DEFAULT_MODEL.id, effort: 'high' };

export interface RuntimeEditor {
  /** O modelo e o esforço escolhidos (o nome `draft` é o do rascunho de agente, que os inclui). */
  readonly draft: Selection;
  readonly models: readonly Model[];
  /** O provedor do modelo escolhido. */
  readonly provider: Runtime['provider'];
  /** Os esforços que o modelo escolhido aceita. */
  readonly efforts: readonly Effort[];
  /** Troca o modelo; o esforço que o novo não aceita volta para o médio. */
  readonly chooseModel: (id: string) => void;
  /** Troca o esforço, se o modelo escolhido o aceita. */
  readonly chooseEffort: (id: string) => void;
  /** As permissões, na forma do provedor do modelo escolhido. */
  readonly permissions: PermissionsEditor;
  /** Tudo junto, como o `runtime` de um agente ou de um chat. */
  readonly runtime: Runtime;
  /** Volta ao modelo, ao esforço e às permissões padrão. */
  readonly reset: () => void;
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

/**
 * Como algo vai rodar (um agente, um chat): o modelo, num dos provedores, o esforço que ele aceita e
 * as permissões na forma desse provedor. Começa no modelo padrão, esforço alto, permissões cautelosas.
 */
export function useRuntime(): RuntimeEditor {
  const [selection, setSelection] = useState<Selection>(DEFAULTS);
  const permissions = usePermissions();
  const model = modelOf(selection.model);
  return {
    draft: selection,
    models: MODELS,
    provider: model.provider,
    efforts: EFFORTS[model.provider],
    chooseModel: (id) =>
      setSelection((current) => {
        const efforts: readonly string[] = EFFORTS[modelOf(id).provider];
        return {
          model: id,
          effort: efforts.includes(current.effort) ? current.effort : 'medium',
        };
      }),
    chooseEffort: (id) => {
      const effort = EFFORTS[model.provider].find((option) => option === id);
      if (effort) setSelection((current) => ({ ...current, effort }));
    },
    permissions,
    runtime: runtimeOf(model, selection.effort, permissions),
    reset: () => {
      setSelection(DEFAULTS);
      permissions.reset();
    },
  };
}
