import type { ReactElement, ReactNode } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Window, type WindowMoves } from '../../../design-system/patterns/window.pattern';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Project } from '../../../../../shared/schemas/project.schema';
import { useCrew } from '../../agents/hooks/use-crew.hook';
import { useOpened } from '../../projects/hooks/use-opened.hook';
import { useLibrary, type Library } from '../hooks/use-library.hook';
import { useWording } from '../hooks/use-wording.hook';
import { ListComponent } from './list.component';

export interface WindowProps {
  /** Os botões de maximizar e fechar, no canto do cabeçalho. */
  readonly close: ReactNode;
  readonly moves?: WindowMoves | undefined;
  /** Abre o chat de uma execução. */
  readonly onOpen: (chat: string, project: string) => void;
}

/** Os gatilhos de um projeto aberto, com os agentes dele, e os arquivos que não se leem. */
function Group({
  project,
  library,
  onOpen,
}: {
  readonly project: Project;
  readonly library: Library;
  readonly onOpen: (chat: string, project: string) => void;
}): ReactElement {
  const { agents } = useCrew(project.path);
  const invalid =
    library.state.status === 'ready'
      ? library.state.invalid.filter((broken) => broken.project === project.path)
      : [];
  return (
    <Field title={project.name}>
      <ListComponent
        agents={agents}
        faces
        library={library}
        onOpen={onOpen}
        project={project.path}
        triggers={library.triggers.filter((trigger) => trigger.project === project.path)}
      />
      {invalid.map((broken) => (
        <Text key={broken.path} size="small" tone="danger">
          {`${broken.path}: ${broken.message}`}
        </Text>
      ))}
    </Field>
  );
}

/**
 * A página das automações: os gatilhos de cada projeto aberto nesta máquina, separados por projeto,
 * com o que está ligado para a pessoa, o próximo horário e a última execução de cada um, e criar,
 * editar, disparar e apagar no próprio lugar.
 */
export function WindowComponent({ close, moves, onOpen }: WindowProps): ReactElement {
  const wording = useWording();
  const library = useLibrary();
  const opened = useOpened();
  const projects = opened.state.status === 'ready' ? opened.state.projects : [];
  return (
    <Window
      header={
        <>
          <Icon name="automations" size="small" tone="faint" />
          <Text inline>{wording.automations}</Text>
          <Spacer />
          {close}
        </>
      }
      moves={moves}
    >
      <Text size="small" tone="muted">
        {wording.automationsHint}
      </Text>
      {opened.state.status === 'ready' && projects.length === 0 && (
        <Text size="small" tone="faint">
          {wording.noProjects}
        </Text>
      )}
      {projects.map((project) => (
        <Group key={project.path} library={library} onOpen={onOpen} project={project} />
      ))}
      {library.state.status === 'failed' && (
        <Text size="small" tone="danger">
          {library.state.error.message}
        </Text>
      )}
    </Window>
  );
}
