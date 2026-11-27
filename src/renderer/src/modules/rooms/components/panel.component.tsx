import { useState, type ReactElement } from 'react';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Layout } from '../../../design-system/primitives/layout.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { Panel } from '../../../design-system/primitives/panel.primitive';
import { Sidebar } from '../../../design-system/primitives/sidebar.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import { useLibrary as useAgents } from '../../agents/hooks/use-library.hook';
import { useText } from '../../language/hooks/use-text.hook';
import { useLibrary } from '../hooks/use-library.hook';
import { usePlan } from '../hooks/use-plan.hook';
import { EditorComponent } from './editor.component';
import { RoomComponent } from './room.component';

interface BarProps {
  readonly rooms: readonly Room[];
  readonly open: string | undefined;
  /** O nome do rascunho, no topo da barra, enquanto cria (nenhum fora da criação). */
  readonly draft: string | undefined;
  readonly onNew: () => void;
  readonly onOpen: (slug: string) => void;
}

/** A barra: o título com o "+" de criar, o rascunho (criando) e as salas. */
function Bar({ rooms, open, draft, onNew, onOpen }: BarProps): ReactElement {
  const text = useText();
  return (
    <Sidebar
      action={
        <IconButton
          disabled={draft !== undefined}
          icon="add"
          label={text.newRoom}
          onPress={onNew}
          shape="small"
        />
      }
      label={text.rooms}
      title={text.rooms}
    >
      {draft !== undefined && (
        <NavItem
          active
          detail={text.draft}
          icon="rooms"
          label={draft.trim() || text.newRoom}
          onPress={() => {}}
        />
      )}
      {rooms.map((room) => (
        <NavItem
          active={room.slug === open}
          icon="rooms"
          key={room.slug}
          label={room.name}
          onPress={() => onOpen(room.slug)}
        />
      ))}
    </Sidebar>
  );
}

/** Os agentes que já chegaram (nenhum enquanto carregam ou se falharam). */
function agentsOf(state: ReturnType<typeof useAgents>['state']): readonly Agent[] {
  return state.status === 'ready' ? state.agents : [];
}

/** A sala aberta: a escolhida, ou a primeira até escolher uma. */
function opened(rooms: readonly Room[], selected: string): Room | undefined {
  return rooms.find((room) => room.slug === selected) ?? rooms[0];
}

/**
 * A seção Salas: a barra com o "+" de criar e as salas, e, ao lado, a sala aberta ou a criação de
 * uma nova, na própria tela. Sem nenhuma sala, a seção já abre na criação da primeira.
 */
export function PanelComponent(): ReactElement {
  const text = useText();
  const library = useLibrary();
  const agents = agentsOf(useAgents().state);
  const rooms = library.state.status === 'ready' ? library.state.rooms : [];
  const editor = usePlan(rooms);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState('');
  const first = library.state.status === 'ready' && rooms.length === 0;
  const drafting = creating || first;
  const current = drafting ? undefined : opened(rooms, selected);
  return (
    <Layout variant="workspace">
      <Bar
        draft={drafting ? editor.plan.name : undefined}
        onNew={() => {
          editor.reset();
          setCreating(true);
        }}
        onOpen={(slug) => {
          setCreating(false);
          setSelected(slug);
        }}
        open={current?.slug}
        rooms={rooms}
      />
      <Panel>
        {library.state.status === 'failed' && <Text tone="danger">{text.roomsFailed}</Text>}
        {drafting && (
          <EditorComponent
            agents={agents}
            editor={editor}
            first={first}
            onCancel={() => setCreating(false)}
            onCreate={async (room) => {
              const failure = await library.create(room);
              if (!failure) {
                setCreating(false);
                setSelected(room.slug);
              }
              return failure;
            }}
          />
        )}
        {current && (
          <RoomComponent
            agents={agents}
            onRemove={() => void library.remove(current.slug)}
            room={current}
          />
        )}
      </Panel>
    </Layout>
  );
}
