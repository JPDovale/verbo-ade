import { useState } from 'react';
import type { Runtime } from '../../../../../shared/schemas/agent.schema';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import type { DraftEditor } from '../../agents/hooks/use-draft.hook';
import type { Choices } from './use-choices.hook';

/** O chat aberto como o seletor precisa dele: o id, como ele roda e a conta dele nesta máquina. */
export interface Opened {
  readonly id: string;
  readonly runtime: Runtime;
  readonly connection: string | null;
}

/** Leva o runtime do chat ao rascunho: o modelo e o esforço, e as permissões da forma do provedor. */
function load(editor: DraftEditor, runtime: Runtime): void {
  editor.change({
    effort: runtime.provider === 'codex' ? runtime.reasoningEffort : runtime.effort,
  });
  editor.chooseModel(runtime.model);
  if (runtime.provider === 'claude-code')
    return editor.permissions.choose('permissionMode', runtime.permissionMode);
  editor.permissions.choose('approvalPolicy', runtime.approvalPolicy);
  editor.permissions.choose('sandbox', runtime.sandbox);
}

/**
 * Os seletores de um chat aberto: começam como o chat roda (o modelo, o esforço, as permissões e a
 * conta dele) a cada chat aberto (trocados no próprio render em que o chat chega, sem efeito), e o que a pessoa trocar vale a partir da próxima mensagem, até
 * outro provedor. Nada daqui vai para as escolhas guardadas do chat novo.
 */
export function useRetarget(
  editor: DraftEditor,
  accounts: readonly Connection[] | undefined,
  opened: Opened | undefined,
): Choices {
  const [choice, setChoice] = useState<string>();
  const [loaded, setLoaded] = useState<string>();
  if (opened !== undefined && opened.id !== loaded) {
    setLoaded(opened.id);
    load(editor, opened.runtime);
    setChoice(opened.connection ?? undefined);
  }
  const usable = (accounts ?? []).filter(
    (connection) => connection.provider === editor.runtime?.provider,
  );
  const account = usable.find((connection) => connection.id === choice)?.id ?? usable[0]?.id;
  return { all: accounts ?? [], usable, account, chooseAccount: setChoice };
}
