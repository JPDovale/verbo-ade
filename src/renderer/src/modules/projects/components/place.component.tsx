import { useState, type ReactElement } from 'react';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { NavSection } from '../../../design-system/primitives/nav-section.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Project } from '../../../../../shared/schemas/project.schema';
import { useOpened } from '../hooks/use-opened.hook';
import { useWording } from '../hooks/use-wording.hook';

/** Um projeto aberto: o nome, quem é a pessoa nele e o botão de fechá-lo nesta máquina. */
function ProjectEntry({
  project,
  active,
  onPress,
  onClose,
}: {
  readonly project: Project;
  readonly active: boolean;
  readonly onPress: () => void;
  readonly onClose: () => void;
}): ReactElement {
  const wording = useWording();
  return (
    <Stack direction="row" gap="tiny">
      <Stack align="stretch" fill>
        <NavItem
          active={active}
          detail={project.person ?? wording.noPerson}
          label={project.name}
          onPress={onPress}
        />
      </Stack>
      <IconButton
        icon="close"
        label={wording.closeProject(project.name)}
        onPress={onClose}
        shape="small"
      />
    </Stack>
  );
}

/**
 * Onde se trabalha, no topo da barra: a pasta pessoal (`~/.verbo-ade`) ou um dos projetos abertos
 * nesta máquina (repositórios git com a `.verbo`). O "+" abre o diálogo de pasta do sistema e abre o
 * repositório da pasta escolhida, que passa a ser o ambiente; fechar um projeto só o tira da lista
 * (e, se era o escolhido, volta à pasta pessoal).
 */
export function PlaceComponent({
  project,
  onSelect,
}: {
  /** O projeto escolhido (a raiz dele); sem ele, a pasta pessoal. */
  readonly project: string | undefined;
  readonly onSelect: (project?: string) => void;
}): ReactElement {
  const wording = useWording();
  const projects = useOpened();
  const [error, setError] = useState<string | undefined>();
  const listed = projects.state.status === 'ready' ? projects.state.projects : [];
  const open = async (): Promise<void> => {
    const opened = await projects.open(wording.openProject);
    setError(opened.error?.message);
    if (opened.project) onSelect(opened.project.path);
  };
  return (
    <NavSection
      action={
        <IconButton
          icon="add"
          label={wording.openProject}
          onPress={() => void open()}
          shape="small"
        />
      }
      title={wording.places}
    >
      {error !== undefined && (
        <Text size="small" tone="danger">
          {error}
        </Text>
      )}
      <NavItem
        active={project === undefined}
        detail={wording.personalDetail}
        label={wording.personal}
        onPress={() => onSelect()}
      />
      {listed.map((entry) => (
        <ProjectEntry
          active={entry.path === project}
          key={entry.path}
          onClose={() => {
            if (entry.path === project) onSelect();
            void projects.remove(entry.path);
          }}
          onPress={() => onSelect(entry.path)}
          project={entry}
        />
      ))}
      {projects.state.status === 'failed' && (
        <Text size="small" tone="danger">
          {wording.projectsFailed}
        </Text>
      )}
    </NavSection>
  );
}
