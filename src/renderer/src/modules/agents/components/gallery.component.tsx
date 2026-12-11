import type { ReactElement, ReactNode } from 'react';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { CardButton } from '../../../design-system/primitives/card-button.primitive';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Grid } from '../../../design-system/primitives/grid.primitive';
import { Avatar } from '../../../design-system/primitives/avatar.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { useText } from '../../language/hooks/use-text.hook';
import { SpentComponent } from '../../projects/components/spent.component';
import { StatusComponent } from '../../projects/components/status.component';
import { useFolders } from '../../projects/hooks/use-folders.hook';
import { useSandboxes } from '../../projects/hooks/use-sandboxes.hook';
import { useSpent } from '../../projects/hooks/use-spent.hook';
import { useTally } from '../../projects/hooks/use-tally.hook';
import { useUsage } from '../../projects/hooks/use-usage.hook';
import { useWording as useProjectWording } from '../../projects/hooks/use-wording.hook';
import { MarkComponent } from '../../rooms/components/mark.component';
import { useRuntimeLabel } from '../hooks/use-runtime-label.hook';
import { useWording } from '../hooks/use-wording.hook';

export interface GalleryProps {
  readonly agents: readonly Agent[];
  readonly rooms: readonly Room[];
  /** Os agentes ou as salas ainda estão chegando: nada de avisar que não há. */
  readonly loading?: boolean | undefined;
  /** Os agentes pendentes: no projeto, mais de uma conta do provedor e nenhuma escolhida. */
  readonly pending?: readonly string[] | undefined;
  readonly onOpen: (opened: {
    readonly kind: 'agent' | 'room' | 'sandbox';
    readonly slug: string;
  }) => void;
  /** Num projeto (a raiz dele), a galeria mostra também os sandboxes. */
  readonly project?: string | undefined;
  readonly onNewSandbox?: (() => void) | undefined;
  readonly onNewAgent: () => void;
  readonly onNewRoom: () => void;
  /** As conversas arquivadas do lugar (das pastas dadas), no fim da galeria. */
  readonly archived?: ((folders: readonly (string | undefined)[]) => ReactNode) | undefined;
}

/** O que vai embaixo do nome: o modelo, pelo nome, e o codinome (sem codinome, só o modelo). */
function detailOf(agent: Agent, modelOf: (id: string) => string): string {
  const model = modelOf(agent.runtime.model);
  return agent.codename ? `${model} · ${agent.codename}` : model;
}

/**
 * O começo do que o agente faz, para o cartão: a descrição, ou o prompt sem as marcas do Markdown
 * (títulos, listas, ênfase, código), numa linha só. Vazio sem nenhum dos dois.
 */
function excerptOf(agent: Pick<Agent, 'description' | 'systemPrompt'>): string {
  const described = agent.description.trim();
  if (described !== '') return described;
  return agent.systemPrompt
    .replace(/```[\s\S]*?(?:```|$)/g, ' ')
    .replace(/^\s{0,3}(?:#{1,6}|[-*+>]|\d+\.)\s+/gm, '')
    .replace(/[*_`~]+/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 400);
}

/** Uma parte da galeria: o título com o botão de criar e os cartões (ou o aviso de que não há). */
function Part({
  title,
  create,
  onCreate,
  empty,
  children,
}: {
  readonly title: string;
  readonly create: string;
  readonly onCreate: () => void;
  /** O aviso no lugar dos cartões, quando não há nenhum. */
  readonly empty: string | undefined;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <Stack align="stretch" gap="small">
      <Stack direction="row" gap="small">
        <Text size="heading">{title}</Text>
        <Spacer />
        <Button icon="add" onPress={onCreate}>
          {create}
        </Button>
      </Stack>
      {empty === undefined ? (
        <Grid fluid>{children}</Grid>
      ) : (
        <Text size="small" tone="faint">
          {empty}
        </Text>
      )}
    </Stack>
  );
}

/** Os sandboxes do projeto: o ponto de estado, a branch e o estado de cada um, e criar outro. */
/** As escolhas do limite de sandboxes no ar ao mesmo tempo: sem limite, ou de 1 a 8. */
const LIMITS = ['none', '1', '2', '3', '4', '5', '6', '8'] as const;

/** Os estados que contam como no ar: o consumo aparece, e eles ocupam uma vaga do limite. */
const UP: readonly Sandbox['status'][] = ['preparing', 'starting', 'running'];

/**
 * O pé da parte dos sandboxes: o consumo somado dos que estão no ar e quantos podem ficar no ar ao
 * mesmo tempo nesta máquina (os de fora esperam na fila).
 */
function Limit({
  project,
  sandboxes,
}: {
  readonly project: string;
  readonly sandboxes: ReturnType<typeof useSandboxes>;
}): ReactElement {
  const wording = useProjectWording();
  const { up } = useTally(project);
  const spent = useSpent(project);
  const limit = sandboxes.limitOf(project);
  const name = (id: string): string => (id === 'none' ? wording.noLimit : id);
  return (
    <Stack align="center" direction="row" gap="small" wrap>
      <Text size="small" tone="muted">
        {wording.upCount(up)}
      </Text>
      {spent && <SpentComponent spent={spent} />}
      <Spacer />
      <Text size="small" tone="faint">
        {wording.limit}
      </Text>
      <Dropdown
        heading={{ title: wording.limit, hint: wording.limitHint }}
        items={LIMITS.map((id) => ({ id, content: <Text inline>{name(id)}</Text> }))}
        label={wording.limit}
        onChoose={(id) => void sandboxes.setLimit(project, id === 'none' ? null : Number(id))}
        selected={limit === null ? 'none' : String(limit)}
        value={
          <Text inline size="small" tone="muted">
            {limit === null ? wording.noLimit : String(limit)}
          </Text>
        }
        variant="header"
      />
    </Stack>
  );
}

function Sandboxes({
  project,
  members,
  sandboxes,
  onOpen,
  onCreate,
}: {
  readonly project: string;
  /** As outras pastas do contexto achadas nesta máquina: os sandboxes delas também aparecem. */
  readonly members: readonly string[];
  readonly sandboxes: ReturnType<typeof useSandboxes>;
  readonly onOpen: GalleryProps['onOpen'];
  readonly onCreate: () => void;
}): ReactElement {
  const wording = useProjectWording();
  const usage = useUsage(project);
  // Uma worktree em que nada foi iniciado não é um sandbox.
  const own = [project, ...members]
    .flatMap((folder) => sandboxes.of(folder))
    .filter((sandbox) => sandbox.kind !== 'worktree');
  const none = sandboxes.state.status !== 'loading' && own.length === 0;
  /** O consumo de um sandbox no ar, ao lado da linha dele (parado, nada). */
  const spentOf = (sandbox: Sandbox): ReactNode => {
    const reading = usage.get(sandbox.id);
    if (!UP.includes(sandbox.status) || reading === undefined) return undefined;
    return <SpentComponent spent={reading} />;
  };
  return (
    <Stack align="stretch" gap="small">
      <Part
        create={wording.newSandbox}
        empty={none ? wording.noSandboxes : undefined}
        onCreate={onCreate}
        title={wording.sandboxes}
      >
        {own.map((sandbox) => (
          <Card key={sandbox.id}>
            <NavItem
              accessory={spentOf(sandbox)}
              active={false}
              detail={wording.sandboxState(sandbox)}
              height="roomy"
              label={sandbox.branch ?? wording.detached(sandbox.from)}
              leading={<StatusComponent health={sandbox.health} status={sandbox.status} />}
              onPress={() => onOpen({ kind: 'sandbox', slug: sandbox.id })}
              whole
            />
          </Card>
        ))}
      </Part>
      <Limit project={project} sandboxes={sandboxes} />
    </Stack>
  );
}

/**
 * O que só um projeto tem na galeria: os sandboxes e, no fim, as conversas arquivadas das pastas
 * dele (a raiz, as outras pastas do contexto achadas nesta máquina e as dos sandboxes de todas).
 */
function ProjectParts({
  project,
  archived,
  children,
}: {
  readonly project: string;
  readonly archived: GalleryProps['archived'];
  readonly children: (
    sandboxes: ReturnType<typeof useSandboxes>,
    members: readonly string[],
  ) => ReactNode;
}): ReactElement {
  const sandboxes = useSandboxes();
  const members = useFolders(project).here.map(({ path }) => path);
  const folders = [project, ...members].flatMap((folder) => [
    folder,
    ...sandboxes.of(folder).map(({ path }) => path),
  ]);
  return (
    <>
      {children(sandboxes, members)}
      {archived?.(folders)}
    </>
  );
}

/** Os cartões dos agentes: o rosto, o nome, o modelo e o codinome, a marca e o começo do prompt. */
function AgentCards({
  agents,
  pending: waiting,
  onOpen,
}: Pick<GalleryProps, 'agents' | 'pending' | 'onOpen'>): ReactElement {
  const text = useText();
  const { modelOf } = useRuntimeLabel();
  const projects = useProjectWording();
  return (
    <>
      {agents.map((agent) => {
        const pending = waiting?.includes(agent.slug) ?? false;
        const excerpt = excerptOf(agent);
        const detail = pending ? projects.pending : detailOf(agent, modelOf);
        return (
          <CardButton
            key={agent.slug}
            label={`${agent.name} ${detail}`}
            onPress={() => onOpen({ kind: 'agent', slug: agent.slug })}
          >
            <Stack direction="row" gap="small">
              <Avatar
                color={agent.avatar?.color ?? 'yellow'}
                icon={agent.avatar?.icon}
                seed={agent.slug}
                size="medium"
                state={pending ? 'sleeping' : 'idle'}
              />
              <Stack align="stretch" fill gap="hair">
                <Text inline>{agent.name}</Text>
                <Text inline size="small" tone="faint">
                  {detail}
                </Text>
              </Stack>
              <Brand name={agent.runtime.provider} size="small" />
            </Stack>
            <Text lines={3} size="small" tone={excerpt === '' ? 'faint' : 'muted'}>
              {excerpt === '' ? text.noPrompt : excerpt}
            </Text>
          </CardButton>
        );
      })}
    </>
  );
}

/**
 * A galeria de um lugar (a pasta pessoal ou um projeto): os agentes, cada um com o rosto, o nome,
 * o modelo em que roda e o codinome (ou, pendente, o aviso de escolher a conta) e a marca do
 * provedor; as salas, cada uma com a marca dos rostos dos agentes dela; num projeto, também os
 * sandboxes; cada parte com o botão de criar. No fim, as conversas arquivadas do lugar.
 */
export function GalleryComponent(props: GalleryProps): ReactElement {
  const text = useText();
  const wording = useWording();
  const { agents, rooms, onOpen, project } = props;
  const membersOf = (slugs: readonly string[]): Agent[] =>
    slugs.flatMap((slug) => agents.filter((agent) => agent.slug === slug));
  return (
    <Stack align="stretch" gap="large">
      <Part
        create={text.newAgent}
        empty={!props.loading && agents.length === 0 ? wording.noAgentsYet : undefined}
        onCreate={props.onNewAgent}
        title={text.agents}
      >
        <AgentCards agents={agents} onOpen={onOpen} pending={props.pending} />
      </Part>
      <Part
        create={text.newRoom}
        empty={!props.loading && rooms.length === 0 ? wording.noRoomsYet : undefined}
        onCreate={props.onNewRoom}
        title={text.rooms}
      >
        {rooms.map((room) => (
          <Card key={room.slug}>
            <NavItem
              active={false}
              height="roomy"
              label={room.name}
              leading={<MarkComponent agents={membersOf(room.members)} />}
              onPress={() => onOpen({ kind: 'room', slug: room.slug })}
            />
          </Card>
        ))}
      </Part>
      {project === undefined ? (
        props.archived?.([undefined])
      ) : (
        <ProjectParts archived={props.archived} project={project}>
          {(sandboxes, members) => (
            <Sandboxes
              members={members}
              onCreate={() => props.onNewSandbox?.()}
              onOpen={onOpen}
              project={project}
              sandboxes={sandboxes}
            />
          )}
        </ProjectParts>
      )}
    </Stack>
  );
}
