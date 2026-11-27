import { useState, type ReactElement } from 'react';
import { Window } from '../../../design-system/patterns/window.pattern';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Mascot } from '../../../design-system/primitives/mascot.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import { useText } from '../../language/hooks/use-text.hook';
import { EditorComponent } from '../../rooms/components/editor.component';
import { MemberComponent } from '../../rooms/components/member.component';
import { RoomComponent } from '../../rooms/components/room.component';
import { useLibrary as useRooms } from '../../rooms/hooks/use-library.hook';
import { usePlan, type PlanEditor } from '../../rooms/hooks/use-plan.hook';
import { useDraft, type DraftEditor } from '../hooks/use-draft.hook';
import { useLibrary } from '../hooks/use-library.hook';
import { AgentComponent } from './agent.component';
import { CreatorComponent } from './creator.component';
import { SidebarComponent, type Opened } from './sidebar.component';
import { WelcomeComponent } from './welcome.component';

/** O que a janela de criação está criando, se alguma está aberta. */
type Creating = 'agent' | 'room' | undefined;

/** O cabeçalho de uma janela de criação: o que vai nascendo e o botão de fechar. */
function CreationHeading({
  children,
  onClose,
}: {
  readonly children: ReactElement;
  readonly onClose: () => void;
}): ReactElement {
  const text = useText();
  return (
    <>
      {children}
      <Spacer />
      <IconButton icon="close" label={text.close} onPress={onClose} shape="small" />
    </>
  );
}

/** O rascunho do agente no cabeçalho: o mascote e o nome que ele vai ganhando. */
function DraftName({ draft }: { readonly draft: DraftEditor['draft'] }): ReactElement {
  const text = useText();
  return (
    <>
      <Mascot color={draft.color} shape={draft.shape} size="small" />
      <Text inline>{draft.name.trim() || draft.codename || text.newAgent}</Text>
      <Text inline size="small" tone="faint">
        {text.newAgent}
      </Text>
    </>
  );
}

/** O rascunho da sala no cabeçalho: o ícone e o nome que ela vai ganhando. */
function PlanName({ plan }: { readonly plan: PlanEditor['plan'] }): ReactElement {
  const text = useText();
  return (
    <>
      <Icon name="rooms" size="small" tone="faint" />
      <Text inline>{plan.name.trim() || text.newRoom}</Text>
    </>
  );
}

interface MainProps {
  readonly agent: Agent | undefined;
  readonly room: Room | undefined;
  readonly agents: readonly Agent[];
  readonly failed: string | undefined;
  readonly onCreate: () => void;
  readonly onRemoveRoom: (slug: string) => void;
}

/** O cabeçalho da janela principal: o agente aberto, a sala aberta (com apagar) ou o nome do app. */
function MainHeading({ agent, room, onRemoveRoom }: MainProps): ReactElement {
  const text = useText();
  if (agent) return <MemberComponent agent={agent} />;
  if (!room) return <Text inline>Imago</Text>;
  return (
    <>
      <Icon name="rooms" size="small" tone="faint" />
      <Text inline>{room.name}</Text>
      <Spacer />
      <IconButton
        icon="remove"
        label={text.removeRoom}
        onPress={() => onRemoveRoom(room.slug)}
        shape="small"
        tone="danger"
      />
    </>
  );
}

/** A janela principal: o agente ou a sala aberta; sem nada aberto, as boas-vindas. */
function MainWindow(props: MainProps): ReactElement {
  const { agent, room, agents, failed, onCreate } = props;
  return (
    <Window header={<MainHeading {...props} />}>
      {failed && <Text tone="danger">{failed}</Text>}
      {agent && <AgentComponent agent={agent} />}
      {room && <RoomComponent agents={agents} room={room} />}
      {!agent && !room && <WelcomeComponent onCreate={onCreate} />}
    </Window>
  );
}

interface CreationProps {
  readonly creating: Creating;
  readonly agents: readonly Agent[];
  readonly rooms: readonly Room[];
  readonly editor: DraftEditor;
  readonly plan: PlanEditor;
  readonly createAgent: (agent: Agent) => Promise<AppError | undefined>;
  readonly createRoom: (room: Room) => Promise<AppError | undefined>;
  readonly onClose: () => void;
  /** O que nasceu, para a janela principal abrir. */
  readonly onCreated: (created: Opened) => void;
}

/** A janela de criação ao lado da principal: a de um agente ou a de uma sala, com o botão de fechar. */
function CreationWindow(props: CreationProps): ReactElement | null {
  const { creating, agents, rooms, editor, plan, onClose, onCreated } = props;
  if (creating === 'agent')
    return (
      <Window
        header={
          <CreationHeading onClose={onClose}>{<DraftName draft={editor.draft} />}</CreationHeading>
        }
      >
        <CreatorComponent
          editor={editor}
          first={agents.length === 0}
          onCancel={onClose}
          onCreate={async (agent) => {
            const failure = await props.createAgent(agent);
            if (!failure) onCreated({ kind: 'agent', slug: agent.slug });
            return failure;
          }}
        />
      </Window>
    );
  if (creating !== 'room') return null;
  return (
    <Window
      header={<CreationHeading onClose={onClose}>{<PlanName plan={plan.plan} />}</CreationHeading>}
    >
      <EditorComponent
        agents={agents}
        editor={plan}
        first={rooms.length === 0}
        onCancel={onClose}
        onCreate={async (room) => {
          const failure = await props.createRoom(room);
          if (!failure) onCreated({ kind: 'room', slug: room.slug });
          return failure;
        }}
      />
    </Window>
  );
}

/** A mensagem de quando os agentes ou as salas não chegaram. */
function failureOf(
  text: ReturnType<typeof useText>,
  agents: { readonly status: string },
  rooms: { readonly status: string },
): string | undefined {
  if (agents.status === 'failed') return text.agentsFailed;
  return rooms.status === 'failed' ? text.roomsFailed : undefined;
}

/**
 * A seção Agentes, em quadros flutuantes: a barra lateral (os agentes e as salas), que pode ser
 * recolhida; a janela principal, com as boas-vindas, um agente ou uma sala; e, ao criar um agente ou
 * uma sala, uma janela de criação ao lado, que fecha quando termina ou é fechada.
 */
export function PanelComponent({
  collapsed,
  random,
}: {
  readonly collapsed: boolean;
  readonly random?: (() => number) | undefined;
}): ReactElement {
  const text = useText();
  const library = useLibrary();
  const roomsLibrary = useRooms();
  const agents = library.state.status === 'ready' ? library.state.agents : [];
  const rooms = roomsLibrary.state.status === 'ready' ? roomsLibrary.state.rooms : [];
  const editor = useDraft(agents, random);
  const plan = usePlan(rooms);
  const [opened, setOpened] = useState<Opened>();
  const [creating, setCreating] = useState<Creating>();
  const close = (): void => setCreating(undefined);
  const newAgent = (): void => {
    editor.restart();
    setCreating('agent');
  };
  return (
    <>
      {!collapsed && (
        <SidebarComponent
          agents={agents}
          draft={creating === 'agent' ? editor.draft : undefined}
          onNewAgent={newAgent}
          onNewRoom={() => {
            plan.reset();
            setCreating('room');
          }}
          onOpen={setOpened}
          opened={opened}
          plan={creating === 'room' ? plan.plan.name : undefined}
          rooms={rooms}
        />
      )}
      <MainWindow
        agent={agents.find((agent) => opened?.kind === 'agent' && agent.slug === opened.slug)}
        agents={agents}
        failed={failureOf(text, library.state, roomsLibrary.state)}
        onCreate={newAgent}
        onRemoveRoom={(slug) => {
          setOpened(undefined);
          void roomsLibrary.remove(slug);
        }}
        room={rooms.find((room) => opened?.kind === 'room' && room.slug === opened.slug)}
      />
      <CreationWindow
        agents={agents}
        createAgent={library.create}
        createRoom={roomsLibrary.create}
        creating={creating}
        editor={editor}
        onClose={close}
        onCreated={(created) => {
          close();
          setOpened(created);
        }}
        plan={plan}
        rooms={rooms}
      />
    </>
  );
}
