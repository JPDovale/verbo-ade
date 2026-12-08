import type { ReactElement, ReactNode } from 'react';
import { PullsComponent } from '../../triggers/components/pulls.component';
import { Window, type WindowMoves } from '../../../design-system/patterns/window.pattern';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useBranches } from '../hooks/use-branches.hook';
import { useFolders } from '../hooks/use-folders.hook';
import { useWording } from '../hooks/use-wording.hook';
import { BaseComponent } from './base.component';
import { FoldersComponent } from './folders.component';

export interface MineWindowProps {
  /** A raiz do projeto (a branch base é dele). */
  readonly project: string;
  /** Os agentes do projeto. */
  readonly agents: readonly Agent[];
  /** Os botões do canto do cabeçalho (maximizar, fechar). */
  readonly close: ReactNode;
  readonly moves?: WindowMoves | undefined;
  /** Abre o chat de uma execução da revisão dos pull requests. */
  readonly onOpen: (chat: string, project: string) => void;
}

/**
 * As configurações do projeto, numa janela: a branch base e as pastas do contexto (do time todo) e a
 * revisão dos pull requests (o agente que revisa a fila deles, um de cada vez). A conta com que cada
 * agente roda para a pessoa se escolhe na edição dele, junto com o modelo.
 */
export function MineWindowComponent({
  project,
  agents,
  close,
  moves,
  onOpen,
}: MineWindowProps): ReactElement {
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
        <PullsComponent agents={agents} onOpen={onOpen} project={project} />
      </Stack>
    </Window>
  );
}
