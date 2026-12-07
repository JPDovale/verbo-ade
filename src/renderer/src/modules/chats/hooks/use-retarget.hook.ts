import { useState } from 'react';
import type { Runtime } from '../../../../../shared/schemas/agent.schema';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import { harnessEffortOf, settingOf } from '../../../../../shared/schemas/harness.schema';
import type { DraftEditor } from '../../agents/hooks/use-draft.hook';
import type { Choices } from './use-choices.hook';

/** O chat aberto como o seletor precisa dele: o id, como ele roda e a conta dele nesta máquina. */
export interface Opened {
  readonly id: string;
  readonly runtime: Runtime;
  readonly connection: string | null;
}

/** As ferramentas que o runtime lista na chave dada (nenhuma, se ela não é uma lista). */
function toolsOf(runtime: Runtime, key: string): readonly string[] {
  const listed = runtime[key];
  return Array.isArray(listed) ? listed : [];
}

/**
 * Leva o runtime do chat ao rascunho: o modelo e o esforço, as escolhas que o harness declara e as
 * ferramentas liberadas ou bloqueadas (as de um MCP também: sem elas, a próxima mensagem as tiraria).
 */
function load(editor: DraftEditor, runtime: Runtime): void {
  const harness = editor.harnesses.find((one) => one.id === runtime.provider);
  if (!harness) return;
  editor.change({ effort: harnessEffortOf(harness, runtime) });
  editor.chooseModel(runtime.model);
  const { permissions } = editor;
  permissions.reset();
  harness.settings.forEach((setting) => permissions.choose(setting, settingOf(runtime, setting)));
  const ruled = harness.rules;
  if (!ruled) return;
  toolsOf(runtime, ruled.allow).forEach((tool) => permissions.chooseRule(tool, 'allow'));
  toolsOf(runtime, ruled.deny).forEach((tool) => permissions.chooseRule(tool, 'deny'));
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
  // O chat só é lido no rascunho quando os harnesses chegam: antes, os modelos ainda não existem.
  if (opened !== undefined && opened.id !== loaded && editor.harnesses.length > 0) {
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
