import { useEffect, useState } from 'react';
import { slugify } from '../../../../../shared/kernel/slug';
import {
  DEFAULT_ATTEMPTS,
  type Agent,
  type AgentEval,
} from '../../../../../shared/schemas/agent.schema';

/** O que se edita dos evals de um agente: a lista, os scripts (arquivo → texto) e as rodadas. */
interface Draft {
  readonly evals: readonly AgentEval[];
  readonly scripts: Readonly<Record<string, string>>;
  readonly attempts: number;
}

/** Um eval novo: um script (com o texto dele) ou uma bateria dos testes do projeto. */
type NewEval =
  | { readonly kind: 'script'; readonly name: string; readonly text: string }
  | { readonly kind: 'suite'; readonly name: string; readonly suite: string };

export interface Evals {
  readonly draft: Draft;
  /** Os scripts ainda não chegaram do servidor. */
  readonly loading: boolean;
  /** Algo mudou desde o que está gravado. */
  readonly dirty: boolean;
  readonly saving: boolean;
  /** Por que não deu (ler ou salvar); `null` quando deu. */
  readonly error: string | null;
  /** O que foi gravado por último deu certo. */
  readonly saved: boolean;
  readonly add: (check: NewEval) => void;
  readonly remove: (name: string) => void;
  readonly editScript: (file: string, text: string) => void;
  readonly setAttempts: (attempts: number) => void;
  /**
   * Grava o agente com os evals e os scripts em uso: o agente dado (o editado, com o resto das
   * mudanças) ou, sem ele, o que chegou. Devolve se deu.
   */
  readonly save: (base?: Agent) => Promise<boolean>;
  /** Volta ao que está gravado. */
  readonly discard: () => void;
}

/** O arquivo do script de um eval novo: o nome em kebab-case, sem repetir um que já existe. */
function fileOf(name: string, taken: Readonly<Record<string, string>>): string {
  const base = slugify(name) || 'eval';
  const files = Array.from({ length: Object.keys(taken).length + 1 }, (_, index) =>
    index === 0 ? `${base}.sh` : `${base}-${String(index + 1)}.sh`,
  );
  return files.find((file) => !(file in taken)) ?? `${base}.sh`;
}

/** O que o agente já tem gravado, com os scripts dados. */
function draftOf(agent: Agent, scripts: Readonly<Record<string, string>>): Draft {
  return { evals: agent.evals ?? [], scripts, attempts: agent.attempts ?? DEFAULT_ATTEMPTS };
}

/** Os scripts que algum eval usa (os outros saem da pasta ao salvar). */
function usedScripts(draft: Draft): Record<string, string> {
  const used = new Set(
    draft.evals.flatMap((check) =>
      check.script === undefined ? [] : [check.script.slice('evals/'.length)],
    ),
  );
  return Object.fromEntries(Object.entries(draft.scripts).filter(([file]) => used.has(file)));
}

/**
 * O agente com os evals e as rodadas do rascunho; um que não tinha evals nem rodadas e continua sem
 * (nenhum eval, as rodadas padrão) fica sem os campos, como estava no arquivo.
 */
function withEvals(agent: Agent, draft: Draft): Agent {
  const { evals: _evals, attempts: _attempts, ...rest } = agent;
  const evals =
    draft.evals.length === 0 && agent.evals === undefined ? {} : { evals: [...draft.evals] };
  const attempts =
    draft.attempts === DEFAULT_ATTEMPTS && agent.attempts === undefined
      ? {}
      : { attempts: draft.attempts };
  return { ...rest, ...evals, ...attempts };
}

/**
 * Os evals de um agente em edição: lê os scripts da pasta `evals/` dele, deixa adicionar (um script,
 * com o texto, ou uma bateria dos testes), tirar, editar os scripts e trocar as rodadas, e grava tudo
 * junto no agente (o `agent.md` e a pasta `evals/`) pelo `save` dado.
 */
export function useEvals(
  agent: Agent,
  project: string | undefined,
  save: (agent: Agent, scripts: Record<string, string>) => Promise<string | null>,
): Evals {
  const [stored, setStored] = useState<Draft>(() => draftOf(agent, {}));
  const [draft, setDraft] = useState<Draft>(stored);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    void window.verbo.agents
      .scripts(project === undefined ? { slug: agent.slug } : { slug: agent.slug, project })
      .then((result) => {
        if (!current) return;
        const loaded = draftOf(agent, result.ok ? result.value.scripts : {});
        setStored(loaded);
        setDraft(loaded);
        setError(result.ok ? null : result.error.message);
        setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [agent, project]);
  const change = (next: Draft): void => {
    setDraft(next);
    setSaved(false);
    setError(null);
  };
  return {
    draft,
    loading,
    dirty: JSON.stringify(draft) !== JSON.stringify(stored),
    saving,
    error,
    saved,
    add: (check) => {
      const name = check.name.trim();
      if (name === '' || draft.evals.some((other) => other.name === name)) return;
      if (check.kind === 'suite')
        return change({ ...draft, evals: [...draft.evals, { name, suite: check.suite.trim() }] });
      const file = fileOf(name, draft.scripts);
      change({
        ...draft,
        evals: [...draft.evals, { name, script: `evals/${file}` }],
        scripts: { ...draft.scripts, [file]: check.text },
      });
    },
    remove: (name) =>
      change({ ...draft, evals: draft.evals.filter((check) => check.name !== name) }),
    editScript: (file, text) => change({ ...draft, scripts: { ...draft.scripts, [file]: text } }),
    setAttempts: (attempts) => change({ ...draft, attempts: Math.min(10, Math.max(1, attempts)) }),
    discard: () => change(stored),
    save: async (base) => {
      setSaving(true);
      const scripts = usedScripts(draft);
      const failed = await save(withEvals(base ?? agent, draft), scripts);
      setSaving(false);
      setError(failed);
      if (failed !== null) return false;
      const next = { ...draft, scripts };
      setStored(next);
      setDraft(next);
      setSaved(true);
      return true;
    },
  };
}
