import type { ReactElement, ReactNode } from 'react';
import { Window, type WindowMoves } from '../../../design-system/patterns/window.pattern';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useBranches } from '../hooks/use-branches.hook';
import { useFolders } from '../hooks/use-folders.hook';
import { useWording } from '../hooks/use-wording.hook';
import { BaseComponent } from './base.component';
import { FoldersComponent } from './folders.component';

export interface MineWindowProps {
  /** A raiz do projeto (a branch base é dele). */
  readonly project: string;
  /** Os botões do canto do cabeçalho (maximizar, fechar). */
  readonly close: ReactNode;
  readonly moves?: WindowMoves | undefined;
}

/**
 * As configurações do projeto, numa janela: a branch base e as pastas do contexto, do time todo. A
 * revisão dos pull requests fica nas automações, e a conta de cada agente, na edição dele.
 */
export function MineWindowComponent({ project, close, moves }: MineWindowProps): ReactElement {
  const wording = useWording();
  const branches = useBranches(project);
  const folders = useFolders(project);
  return (
    <Window
      header={
        <>
          <Icon name="settings" size="small" tone="faint" />
          <Text inline>{wording.projectSettings}</Text>
          <Spacer />
          {close}
        </>
      }
      moves={moves}
    >
      <Stack align="stretch" gap="small">
        <BaseComponent branches={branches} />
        <FoldersComponent folders={folders} />
      </Stack>
    </Window>
  );
}
