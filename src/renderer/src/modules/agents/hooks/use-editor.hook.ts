import { useState } from 'react';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Seats } from '../../projects/hooks/use-seats.hook';
import { useAccount, type AgentAccount } from './use-account.hook';
import { useDraft, type DraftEditor } from './use-draft.hook';
import { useEvals, type Evals } from './use-evals.hook';

export interface AgentEditor {
  /** O rosto, o nome, a descrição, o prompt, o modelo, as permissões e os MCPs. */
  readonly draft: DraftEditor;
  /** Os evals, os scripts e as rodadas. */
  readonly evals: Evals;
  /** A conta com que ele roda para a pessoa, escolhida junto com o modelo. */
  readonly account: AgentAccount;
  /** Algo mudou desde o que está gravado. */
  readonly dirty: boolean;
  readonly saving: boolean;
  /** Por que não deu (ler os scripts ou salvar); `null` quando deu. */
  readonly error: string | null;
  /** O que foi gravado por último deu certo, e nada mudou depois. */
  readonly saved: boolean;
  /** Grava tudo junto: o `agent.md`, a pasta `evals/` e a conta no arquivo da pessoa. */
  readonly save: () => Promise<void>;
  /** Volta tudo ao que está gravado. */
  readonly discard: () => void;
}

/**
 * Se o rascunho mudou desde o que está gravado: a referência é o agente como o rascunho intocado o
 * monta, com os harnesses já chegados (sem ela ainda, só se algo foi tocado).
 */
function useChanged(draft: DraftEditor): boolean {
  const shown = draft.agent === undefined ? '' : JSON.stringify(draft.agent);
  const [baseline, setBaseline] = useState<string>();
  const settled = draft.pristine && draft.known.length > 0 && shown !== '';
  if (settled && shown !== baseline) setBaseline(shown);
  return baseline === undefined ? !draft.pristine : shown !== baseline;
}

/**
 * A edição de um agente que existe, com um salvar só para tudo: o rascunho dele (que começa no que
 * ele tem) e os evals. O que está gravado é a referência do que mudou. Quando o agente muda por fora
 * (outra janela, o git, o próprio salvar) e nada mudou aqui, o rascunho recomeça dele; com mudanças
 * por salvar, elas ficam (e o salvar recusa gravar por cima do que mudou por fora).
 */
export function useEditor(
  agent: Agent,
  project: string | undefined,
  onSave: (agent: Agent, scripts: Record<string, string>) => Promise<string | null>,
  seats?: Seats,
): AgentEditor {
  const draft = useDraft([], Math.random, undefined, agent);
  const evals = useEvals(agent, project, onSave);
  const account = useAccount(agent.slug, draft.harness?.id, project, seats);
  const [refused, setRefused] = useState<string>();
  const changed = useChanged(draft);
  const edited = changed || evals.dirty;
  const dirty = edited || account.dirty;
  // O agente que chegou (o gravado agora, ou mudado por fora): sem mudanças aqui, ou logo depois de
  // salvar, o rascunho recomeça dele.
  const stored = JSON.stringify(agent);
  const [seen, setSeen] = useState(stored);
  const [landing, setLanding] = useState(false);
  if (stored !== seen) {
    setSeen(stored);
    setLanding(false);
    if (landing || !changed) draft.restart();
  }
  return {
    draft,
    evals,
    account,
    dirty,
    saving: evals.saving,
    error: evals.error ?? refused ?? null,
    saved: evals.saved && !dirty,
    save: async () => {
      if (!draft.agent || !dirty) return;
      if (edited && !(await evals.save(draft.agent))) return;
      if (edited) setLanding(true);
      setRefused(await account.save());
    },
    discard: () => {
      draft.restart();
      evals.discard();
      account.discard();
    },
  };
}
