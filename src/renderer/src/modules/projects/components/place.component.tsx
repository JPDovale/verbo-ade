import { useState, type ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { NavSection } from '../../../design-system/primitives/nav-section.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import type { Project } from '../../../../../shared/schemas/project.schema';
import { useOpened } from '../hooks/use-opened.hook';
import { useWording } from '../hooks/use-wording.hook';

/** A pasta a abrir, digitada na própria barra (sem diálogo), e o erro da última tentativa. */
function OpenForm({
  onOpen,
  onCancel,
}: {
  readonly onOpen: (path: string) => Promise<string | undefined>;
  readonly onCancel: () => void;
}): ReactElement {
  const wording = useWording();
  const [path, setPath] = useState('');
  const [error, setError] = useState<string | undefined>();
  const submit = (): void => {
    if (path.trim() === '') return;
    void onOpen(path.trim()).then(setError);
  };
  return (
    <Stack align="stretch" gap="small">
      <TextField focused label={wording.folder} onChange={setPath} onSubmit={submit} value={path} />
      {error !== undefined && (
        <Text size="small" tone="danger">
          {error}
        </Text>
      )}
      <Stack direction="row" gap="small">
        <Button disabled={path.trim() === ''} onPress={submit}>
          {wording.open}
        </Button>
        <Button onPress={onCancel} variant="quiet">
          {wording.cancel}
        </Button>
      </Stack>
    </Stack>
  );
}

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
 * nesta máquina (repositórios git com a `.verbo`). O "+" abre outro projeto pela pasta, digitada ali
 * mesmo; fechar um projeto só o tira da lista (e, se era o escolhido, volta à pasta pessoal).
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
  const [opening, setOpening] = useState(false);
  const listed = projects.state.status === 'ready' ? projects.state.projects : [];
  const open = async (path: string): Promise<string | undefined> => {
    const added = await projects.add(path);
    if (added.error) return added.error.message;
    setOpening(false);
    onSelect(added.project?.path);
    return undefined;
  };
  return (
    <NavSection
      action={
        <IconButton
          active={opening}
          icon="add"
          label={wording.openProject}
          onPress={() => setOpening(!opening)}
          shape="small"
        />
      }
      title={wording.places}
    >
      {opening && <OpenForm onCancel={() => setOpening(false)} onOpen={open} />}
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
