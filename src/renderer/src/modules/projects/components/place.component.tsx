import { useState, type ReactElement } from 'react';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { NavSection } from '../../../design-system/primitives/nav-section.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Project } from '../../../../../shared/schemas/project.schema';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { useBranches } from '../hooks/use-branches.hook';
import { useOpened } from '../hooks/use-opened.hook';
import { useSandboxes } from '../hooks/use-sandboxes.hook';
import { useWording } from '../hooks/use-wording.hook';
import { BaseComponent } from './base.component';
import { StatusComponent } from './status.component';

/**
 * Uma janela dos sandboxes: a de um sandbox (o slug é o id), a de criar um no projeto ou a dos
 * testes do projeto (o slug é a raiz).
 */
export type SandboxWindow =
  | { readonly kind: 'sandbox'; readonly slug: string }
  | { readonly kind: 'new-sandbox'; readonly slug: string }
  | { readonly kind: 'tests'; readonly slug: string };

/** Uma janela que o projeto abre: a dos sandboxes, ou a das configurações da pessoa nele. */
type ProjectWindow = SandboxWindow | { readonly kind: 'mine'; readonly slug: string };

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

/** Um sandbox na barra: o estado, o nome e a branch; pressioná-lo passa a trabalhar na cópia dele. */
function SandboxEntry({
  sandbox,
  active,
  onPress,
  onOpen,
}: {
  readonly sandbox: Sandbox;
  readonly active: boolean;
  readonly onPress: () => void;
  readonly onOpen: () => void;
}): ReactElement {
  const wording = useWording();
  return (
    <Stack direction="row" gap="tiny">
      <Stack align="stretch" fill>
        <NavItem
          active={active}
          detail={`${sandbox.branch ?? wording.detached(sandbox.from)} · ${wording.status(sandbox.status)}`}
          label={sandbox.name}
          leading={<StatusComponent status={sandbox.status} />}
          onPress={onPress}
        />
      </Stack>
      <IconButton
        icon="terminal"
        label={wording.openSandbox(sandbox.name)}
        onPress={onOpen}
        shape="small"
      />
    </Stack>
  );
}

/**
 * O projeto em que se trabalha (ou o de um sandbox dele), aberto na barra: as configurações da
 * pessoa (com quantos agentes esperam uma conta), a branch base e os sandboxes, com o "+" que abre a
 * janela de criar um.
 */
function ProjectDetail({
  root,
  place,
  sandboxes,
  pending,
  onSelect,
  onOpen,
}: {
  readonly root: string;
  readonly place: string | undefined;
  readonly sandboxes: readonly Sandbox[];
  readonly pending: number;
  readonly onSelect: (project?: string) => void;
  readonly onOpen: (target: ProjectWindow) => void;
}): ReactElement {
  const wording = useWording();
  const branches = useBranches(root);
  return (
    <Stack align="stretch" gap="small">
      <NavItem
        active={false}
        detail={wording.pendingCount(pending)}
        icon="settings"
        label={wording.yourSettings}
        onPress={() => onOpen({ kind: 'mine', slug: root })}
      />
      <BaseComponent branches={branches} />
      <NavItem
        active={false}
        icon="test"
        label={wording.tests}
        onPress={() => onOpen({ kind: 'tests', slug: root })}
      />
      <Stack direction="row" gap="tiny" align="center">
        <Stack align="stretch" fill>
          <Text size="small" tone="faint">
            {wording.sandboxes}
          </Text>
        </Stack>
        <IconButton
          icon="add"
          label={wording.newSandbox}
          onPress={() => onOpen({ kind: 'new-sandbox', slug: root })}
          shape="small"
        />
      </Stack>
      {sandboxes.map((sandbox) => (
        <SandboxEntry
          active={sandbox.path === place}
          key={sandbox.id}
          onOpen={() => onOpen({ kind: 'sandbox', slug: sandbox.id })}
          onPress={() => onSelect(sandbox.path)}
          sandbox={sandbox}
        />
      ))}
    </Stack>
  );
}

/** A raiz do projeto em que se trabalha: o próprio lugar, ou o projeto do sandbox escolhido. */
function rootOf(place: string | undefined, sandboxes: readonly Sandbox[]): string | undefined {
  return sandboxes.find((sandbox) => sandbox.path === place)?.project ?? place;
}

/**
 * Onde se trabalha, no topo da barra: a pasta pessoal (`~/.verbo-ade`) ou um dos projetos abertos
 * nesta máquina (repositórios git com a `.verbo`). O "+" abre o diálogo de pasta do sistema e abre o
 * repositório da pasta escolhida, que passa a ser o ambiente; fechar um projeto só o tira da lista
 * (e, se era o escolhido, volta à pasta pessoal). O projeto escolhido (ou o de um sandbox dele) se
 * abre embaixo: a branch base e os sandboxes, cada um uma cópia limpa onde também se pode trabalhar.
 */
export function PlaceComponent({
  project,
  pending = 0,
  onSelect,
  onOpen,
}: {
  /** O projeto escolhido (a raiz dele); sem ele, a pasta pessoal. */
  readonly project: string | undefined;
  /** Quantos agentes do projeto esperam a pessoa escolher a conta. */
  readonly pending?: number;
  readonly onSelect: (project?: string) => void;
  /**
   * Abre uma janela do projeto (os sandboxes, as configurações da pessoa); sem quem abra, a barra não
   * mostra o resto do projeto.
   */
  readonly onOpen?: ((target: ProjectWindow) => void) | undefined;
}): ReactElement {
  const wording = useWording();
  const projects = useOpened();
  const sandboxes = useSandboxes();
  const all = sandboxes.state.status === 'ready' ? sandboxes.state.sandboxes : [];
  const root = rootOf(project, all);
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
        <Stack align="stretch" gap="small" key={entry.path}>
          <ProjectEntry
            active={entry.path === project}
            onClose={() => {
              if (entry.path === root) onSelect();
              void projects.remove(entry.path);
            }}
            onPress={() => onSelect(entry.path)}
            project={entry}
          />
          {onOpen && entry.path === root && (
            <ProjectDetail
              onOpen={onOpen}
              onSelect={onSelect}
              pending={pending}
              place={project}
              root={entry.path}
              sandboxes={sandboxes.of(entry.path)}
            />
          )}
        </Stack>
      ))}
      {projects.state.status === 'failed' && (
        <Text size="small" tone="danger">
          {wording.projectsFailed}
        </Text>
      )}
    </NavSection>
  );
}
