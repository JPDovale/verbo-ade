import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import type { Composer } from '../../../../../shared/schemas/settings.schema';
import type { DraftEditor } from '../../agents/hooks/use-draft.hook';

/**
 * As aprovações que a caixa de mensagem guarda: as que cada harness do servidor mostra nela (com
 * conta ou sem, para a escolha de um não se perder enquanto só o outro está conectado).
 */
function approvalsOf(editor: DraftEditor) {
  return editor.known.flatMap((harness) => harness.settings.filter((setting) => setting.composer));
}

export interface Choices {
  /** Todas as contas desta máquina, de todo provedor (o seletor de modelo mostra cada uma). */
  readonly all: readonly Connection[];
  /** As contas do provedor do modelo escolhido. */
  readonly usable: readonly Connection[];
  /** A conta escolhida: a guardada, se ainda é do provedor do modelo; senão, a primeira dele. */
  readonly account: string | undefined;
  readonly chooseAccount: (id: string) => void;
}

/** As escolhas de agora, no formato em que são guardadas (nenhuma sem um modelo conectado). */
function snapshotOf(editor: DraftEditor, account: string | undefined): Composer | undefined {
  if (!editor.runtime) return undefined;
  const approvals = Object.fromEntries(
    approvalsOf(editor).map((setting) => [setting.key, editor.permissions.valueOf(setting)]),
  );
  return {
    model: editor.draft.model,
    effort: editor.draft.effort,
    ...(account === undefined ? {} : { account }),
    ...approvals,
  };
}

/** As escolhas de agora são exatamente as guardadas: nada a gravar. */
function same(snapshot: Composer, saved: Composer | undefined): boolean {
  return JSON.stringify(snapshot) === JSON.stringify({ ...snapshot, ...saved });
}

/** Leva as escolhas guardadas ao rascunho: o modelo (se o provedor dele tem conta) e o esforço, e as aprovações. */
function apply(editor: DraftEditor, saved: Composer): void {
  if (saved.model !== undefined && editor.models.some((model) => model.id === saved.model)) {
    if (saved.effort !== undefined) editor.change({ effort: saved.effort });
    editor.chooseModel(saved.model);
  }
  approvalsOf(editor).forEach((setting) => {
    const value = saved[setting.key];
    if (value !== undefined) editor.permissions.choose(setting, value);
  });
}

/** As contas do provedor do rascunho e a escolhida: a pedida, se ainda serve, senão a primeira. */
function accountOf(
  accounts: readonly Connection[],
  provider: string | undefined,
  wanted: string | undefined,
): { readonly usable: Connection[]; readonly account: string | undefined } {
  const usable = accounts.filter((connection) => connection.provider === provider);
  return { usable, account: usable.find((one) => one.id === wanted)?.id ?? usable[0]?.id };
}

/**
 * As escolhas da caixa de mensagem de um chat novo, lembradas entre um chat e outro: quando as contas
 * chegam, e de novo a cada vez que um chat novo aparece na janela (`fresh`), as guardadas em
 * `~/.verbo-ade/config/composer.yaml` (e a conta, na pasta privada) voltam ao rascunho; o que não
 * serve mais fica no padrão, que é o primeiro modelo de um provedor conectado. Assim a última troca,
 * feita em qualquer janela, já vem escolhida no próximo chat novo. Daí em diante, cada troca (modelo,
 * esforço, conta, aprovações) é guardada.
 */
export function useChoices(
  editor: DraftEditor,
  accounts: readonly Connection[] | undefined,
  fresh = true,
): Choices {
  const [saved, setSaved] = useState<Composer>();
  const [choice, setChoice] = useState<string>();
  const last = useRef<string>(undefined);
  // As escolhas guardadas só voltam quando as contas e os harnesses (com as escolhas deles) chegam.
  const ready = accounts !== undefined && editor.known.length > 0;
  const restore = useEffectEvent((value: Composer) => {
    apply(editor, value);
    setSaved(value);
    setChoice(undefined);
    // As escolhas que voltam não são uma troca: a primeira foto depois delas não é gravada.
    last.current = undefined;
  });
  useEffect(() => {
    if (!ready || !fresh) return;
    void window.verbo.settings
      .composer({})
      .then((result) => restore(result.ok ? result.value : {}));
  }, [ready, fresh]);
  const { usable, account } = accountOf(
    accounts ?? [],
    editor.runtime?.provider,
    choice ?? saved?.account,
  );
  const snapshot = saved === undefined ? undefined : snapshotOf(editor, account);
  useEffect(() => {
    if (!snapshot) return;
    const key = JSON.stringify(snapshot);
    if (last.current === key) return;
    const first = last.current === undefined;
    last.current = key;
    if (first && same(snapshot, saved)) return;
    void window.verbo.settings.remember({ composer: snapshot });
  });
  return { all: accounts ?? [], usable, account, chooseAccount: setChoice };
}
