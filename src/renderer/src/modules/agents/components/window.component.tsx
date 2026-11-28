import type { ReactElement } from 'react';
import { Window, type WindowMoves } from '../../../design-system/patterns/window.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Mascot } from '../../../design-system/primitives/mascot.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import { useText } from '../../language/hooks/use-text.hook';
import { EditorComponent } from '../../rooms/components/editor.component';
import { MarkComponent } from '../../rooms/components/mark.component';
import { MemberComponent } from '../../rooms/components/member.component';
import { WindowComponent as BrowserWindowComponent } from '../../browser/components/window.component';
import { MineWindowComponent } from '../../projects/components/mine-window.component';
import { SandboxWindowComponent } from '../../projects/components/sandbox-window.component';
import type { Seats } from '../../projects/hooks/use-seats.hook';
import { RoomComponent } from '../../rooms/components/room.component';
import type { PlanEditor } from '../../rooms/hooks/use-plan.hook';
import type { DraftEditor } from '../hooks/use-draft.hook';
import type { Context } from '../hooks/use-tiles.hook';
import { AgentComponent } from './agent.component';
import { EvalsComponent } from './evals.component';
import { RuntimeComponent } from './runtime.component';
import { CreatorComponent } from './creator.component';
import { WelcomeComponent } from './welcome.component';

/** O que uma janela pode pedir à seção. */
export interface WindowActions {
  /** Troca o que esta janela mostra. */
  readonly show: (context: Context) => void;
  readonly close: () => void;
  /** Começa um agente novo nesta janela. */
  readonly newAgent: () => void;
  readonly createAgent: (agent: Agent) => Promise<AppError | undefined>;
  /** Grava um agente que já existe, com os scripts dos evals (sem ele, os evals só aparecem). */
  readonly saveAgent?:
    ((agent: Agent, scripts: Record<string, string>) => Promise<AppError | undefined>) | undefined;
  readonly createRoom: (room: Room) => Promise<AppError | undefined>;
  readonly removeRoom: (slug: string) => void;
  /** Maximiza a janela, ou a devolve ao lugar dela. */
  readonly toggleMaximize: () => void;
  /** Leva às conexões das configurações. */
  readonly connect: () => void;
  /** Começa um chat nesta janela (sem chats na seção, nenhum). */
  readonly newChat?: (() => void) | undefined;
  /** Há uma conta conectada (sem nenhuma, as boas-vindas pedem uma). */
  readonly connected?: boolean;
  /** Troca onde se trabalha (um projeto, a cópia de um sandbox; sem nenhum, a pasta pessoal). */
  readonly select?: ((project: string | undefined) => void) | undefined;
}

export interface WindowComponentProps {
  readonly context: Context;
  readonly agents: readonly Agent[];
  readonly rooms: readonly Room[];
  readonly editor: DraftEditor;
  readonly plan: PlanEditor;
  readonly actions: WindowActions;
  /** Por que os agentes ou as salas não chegaram, se não chegaram. */
  readonly failed?: string | undefined;
  readonly moves?: WindowMoves | undefined;
  /** A janela está maximizada, no lugar de todas. */
  readonly maximized?: boolean;
  /** O projeto dos agentes e das salas (a raiz dele); sem ele, a pasta pessoal. */
  readonly project?: string | undefined;
  /** Como os agentes do projeto rodam para a pessoa e com que conta (o arquivo dela e as contas). */
  readonly seats?: Seats | undefined;
}

interface Shown {
  readonly header: ReactElement;
  readonly body: ReactElement;
  readonly centered?: boolean;
}

/** Os agentes de uma sala, na ordem dela (os que ainda existem). */
function membersOf(slugs: readonly string[], agents: readonly Agent[]): Agent[] {
  return slugs.flatMap((slug) => agents.filter((agent) => agent.slug === slug));
}

/** Os botões de maximizar e fechar a janela, no canto do cabeçalho. */
function Close({
  actions,
  maximized,
}: {
  readonly actions: WindowActions;
  readonly maximized: boolean;
}): ReactElement {
  const text = useText();
  return (
    <>
      <IconButton
        icon={maximized ? 'shrink' : 'enlarge'}
        label={maximized ? text.restore : text.maximize}
        onPress={actions.toggleMaximize}
        shape="tiny"
      />
      <IconButton icon="close" label={text.close} onPress={actions.close} shape="tiny" />
    </>
  );
}

/** Uma sala sem agentes para entrar: o erro, e o atalho para criar um agente. */
function NeedsAgent({ onCreate }: { readonly onCreate: () => void }): ReactElement {
  const text = useText();
  return (
    <Stack align="start" gap="small">
      <Text tone="danger">{text.roomNeedsAgent}</Text>
      <Button icon="add" onPress={onCreate} variant="primary">
        {text.createNewAgent}
      </Button>
    </Stack>
  );
}

function welcome(props: WindowComponentProps): Shown {
  return {
    header: (
      <>
        <Text inline>Verbo ADE</Text>
        <Spacer />
        <Close actions={props.actions} maximized={props.maximized ?? false} />
      </>
    ),
    body: (
      <WelcomeComponent
        connected={props.actions.connected ?? true}
        onChat={props.actions.newChat}
        onConnect={props.actions.connect}
        onCreate={props.actions.newAgent}
      />
    ),
    centered: true,
  };
}

function agentShown(props: WindowComponentProps, slug: string): Shown {
  const agent = props.agents.find((item) => item.slug === slug);
  return {
    header: (
      <>
        {agent && <MemberComponent agent={agent} />}
        <Spacer />
        <Close actions={props.actions} maximized={props.maximized ?? false} />
      </>
    ),
    body: agent ? (
      <AgentComponent agent={agent}>
        {props.project !== undefined && props.seats && (
          <RuntimeComponent
            agent={agent}
            mine={props.seats.mine}
            onConnect={props.actions.connect}
          />
        )}
        {props.actions.saveAgent && (
          <EvalsComponent
            agent={agent}
            onSave={async (next, scripts) =>
              (await props.actions.saveAgent?.(next, scripts))?.message ?? null
            }
            project={props.project}
          />
        )}
      </AgentComponent>
    ) : (
      <></>
    ),
  };
}

function roomShown(
  props: WindowComponentProps,
  slug: string,
  text: ReturnType<typeof useText>,
): Shown {
  const room = props.rooms.find((item) => item.slug === slug);
  return {
    header: (
      <>
        <MarkComponent agents={membersOf(room?.members ?? [], props.agents)} />
        <Text inline>{room?.name ?? slug}</Text>
        <Spacer />
        {room && (
          <IconButton
            icon="remove"
            label={text.removeRoom}
            onPress={() => props.actions.removeRoom(room.slug)}
            shape="tiny"
            tone="danger"
          />
        )}
        <Close actions={props.actions} maximized={props.maximized ?? false} />
      </>
    ),
    body: room ? <RoomComponent agents={props.agents} room={room} /> : <></>,
  };
}

function newAgentShown(props: WindowComponentProps, text: ReturnType<typeof useText>): Shown {
  const { draft } = props.editor;
  return {
    header: (
      <>
        <Mascot color={draft.color} shape={draft.shape} size="small" />
        <Text inline>{draft.name.trim() || text.newAgent}</Text>
        <Text inline size="small" tone="faint">
          {draft.codename}
        </Text>
        <Spacer />
        <Close actions={props.actions} maximized={props.maximized ?? false} />
      </>
    ),
    body: (
      <CreatorComponent
        editor={props.editor}
        first={props.agents.length === 0}
        onCancel={props.actions.close}
        onConnect={props.actions.connect}
        onCreate={async (agent) => {
          const failure = await props.actions.createAgent(agent);
          if (!failure) props.actions.show({ kind: 'agent', slug: agent.slug });
          return failure;
        }}
      />
    ),
  };
}

function newRoomShown(props: WindowComponentProps, text: ReturnType<typeof useText>): Shown {
  const { plan } = props.plan;
  return {
    header: (
      <>
        <MarkComponent agents={membersOf(plan.members, props.agents)} />
        <Text inline>{plan.name.trim() || text.newRoom}</Text>
        <Spacer />
        <Close actions={props.actions} maximized={props.maximized ?? false} />
      </>
    ),
    body:
      props.agents.length === 0 ? (
        <NeedsAgent onCreate={props.actions.newAgent} />
      ) : (
        <EditorComponent
          agents={props.agents}
          editor={props.plan}
          first={props.rooms.length === 0}
          onCancel={props.actions.close}
          onCreate={async (room) => {
            const failure = await props.actions.createRoom(room);
            if (!failure) props.actions.show({ kind: 'room', slug: room.slug });
            return failure;
          }}
        />
      ),
  };
}

function shownOf(props: WindowComponentProps, text: ReturnType<typeof useText>): Shown {
  const { context } = props;
  if (context.kind === 'agent') return agentShown(props, context.slug);
  if (context.kind === 'room') return roomShown(props, context.slug, text);
  if (context.kind === 'new-agent') return newAgentShown(props, text);
  if (context.kind === 'new-room') return newRoomShown(props, text);
  return welcome(props);
}

/** As janelas que vêm do módulo dos projetos: os sandboxes, os testes e as configurações da pessoa. */
function projectWindowOf(props: WindowComponentProps): ReactElement | undefined {
  const { context } = props;
  const close = <Close actions={props.actions} maximized={props.maximized ?? false} />;
  if (context.kind === 'sandbox' || context.kind === 'new-sandbox' || context.kind === 'tests')
    return (
      <SandboxWindowComponent
        close={close}
        moves={props.moves}
        onSelect={props.actions.select}
        onShow={props.actions.show}
        place={props.project}
        target={context}
      />
    );
  if (context.kind !== 'mine' || !props.seats) return undefined;
  return (
    <MineWindowComponent
      agents={props.agents}
      close={close}
      moves={props.moves}
      onConnect={props.actions.connect}
      seats={props.seats}
    />
  );
}

/**
 * Uma janela da seção Agentes, pelo que ela mostra: as boas-vindas (no centro), um agente, uma sala
 * (com a marca dos agentes dela), a criação de um agente ou de uma sala, um sandbox (e a criação
 * de um), que vêm do módulo dos projetos, ou o navegador embutido. Trocar o que ela mostra
 * troca o conteúdo no lugar, com a transição do app.
 */
export function WindowComponent(props: WindowComponentProps): ReactElement {
  const text = useText();
  const { context } = props;
  const fromProject = projectWindowOf(props);
  if (fromProject) return fromProject;
  if (context.kind === 'browser')
    return (
      <BrowserWindowComponent
        close={<Close actions={props.actions} maximized={props.maximized ?? false} />}
        moves={props.moves}
      />
    );
  const shown = shownOf(props, text);
  return (
    <Window centered={shown.centered ?? false} header={shown.header} moves={props.moves}>
      {props.failed && <Text tone="danger">{props.failed}</Text>}
      {shown.body}
    </Window>
  );
}
