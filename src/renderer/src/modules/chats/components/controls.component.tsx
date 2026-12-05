import type { ReactElement, ReactNode } from 'react';
import { Ring } from '../../../design-system/primitives/ring.primitive';
import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';
import type { Choices } from '../hooks/use-choices.hook';
import type { Session } from '../hooks/use-session.hook';
import { useWording } from '../hooks/use-wording.hook';
import { SetupComponent } from './setup.component';
import type { DraftEditor } from '../../agents/hooks/use-draft.hook';

type Usage = Extract<ChatEvent, { type: 'usage' }>;

/**
 * O que a janela de um chat mostra: nada enquanto as contas chegam, as boas-vindas sem nenhuma, o
 * começo de um chat ou o chat aberto.
 */
export type Shown = 'loading' | 'welcome' | 'starter' | 'opened';

/** Os seletores de um chat novo: o rascunho e a conta. */
export interface Setup {
  readonly editor: DraftEditor;
  readonly choices: Choices;
}

/** A janela de contexto do chat aberto, num anel dentro da caixa (nada antes do primeiro turno). */
function Context({ usage }: { readonly usage: Usage | undefined }): ReactElement | null {
  const wording = useWording();
  if (!usage) return null;
  const value = usage.limit === undefined ? undefined : usage.used / usage.limit;
  return <Ring label={wording.context(usage.used, usage.limit)} value={value} />;
}

/**
 * Os seletores dentro da caixa: os do chat novo (lembrados) ou, num chat aberto, os dele e a janela
 * de contexto.
 */
export function ControlsComponent({
  shown,
  fresh,
  live,
  workspace,
}: {
  readonly shown: Shown;
  readonly fresh: Setup;
  readonly live: Session | undefined;
  /** Onde o chat trabalha, num projeto. */
  readonly workspace: ReactNode;
}): ReactElement | null {
  if (shown === 'starter')
    return (
      <>
        <SetupComponent choices={fresh.choices} editor={fresh.editor} />
        {workspace}
      </>
    );
  if (!live) return null;
  return (
    <>
      <SetupComponent choices={live.choices} editor={live.editor} />
      {workspace}
      <Context usage={live.usage} />
    </>
  );
}
