import { useState, type ReactElement, type ReactNode } from 'react';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { NavSection } from '../../../design-system/primitives/nav-section.primitive';
import { Palette } from '../../../design-system/primitives/palette.primitive';
import type { PlaceGroup } from '../../projects/hooks/use-place.hook';
import type { Revision } from '../../projects/hooks/use-revision.hook';
import { useWording } from '../../projects/hooks/use-wording.hook';
import type { ChatsSlot, useChatTiles } from '../hooks/use-chat-tiles.hook';
import { useCrew } from '../hooks/use-crew.hook';

export interface GroupProps {
  readonly group: PlaceGroup;
  readonly chats: ChatsSlot | undefined;
  readonly chatTiles: ReturnType<typeof useChatTiles>;
  readonly revision: Revision;
  /** Abre outra pasta como projeto (o mesmo "Abrir projeto" do seletor da barra de título). */
  readonly onNewProject: () => void;
}

/**
 * As pastas cujos chats são do grupo: a raiz, as dos sandboxes dela e as outras pastas do contexto
 * (pessoal, os sem projeto).
 */
function foldersOf({ root, sandboxes, folders }: PlaceGroup): (string | undefined)[] {
  return [root, ...sandboxes.map((sandbox) => sandbox.path), ...folders];
}

/**
 * O lugar escolhido na barra lateral (o nome dele fica no seletor da barra de título; as janelas dele,
 * na barra de atividades; o que anda nele, na barra de status): no topo, três botões discretos (nova
 * conversa ali, pesquisar as conversas, numa busca por cima do app, e abrir outro projeto, como no
 * seletor); embaixo, as conversas, em faixas.
 */
export function GroupComponent(props: GroupProps): ReactElement {
  const wording = useWording();
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const { group, chats, chatTiles, onNewProject } = props;
  const { root } = group;
  const crew = useCrew(root, props.revision);
  const folders = foldersOf(group);
  const leave = (): void => {
    setSearching(false);
    setQuery('');
  };
  const section = (sought: string, open: (id?: string) => void): ReactNode =>
    chats?.renderSection({
      folders,
      opened: chatTiles.openedIn(folders),
      open,
      query: sought,
      crew: {
        agents: crew.agents,
        rooms: crew.rooms,
        loading:
          crew.library.state.status === 'loading' || crew.roomsLibrary.state.status === 'loading',
      },
    });
  return (
    <NavSection level="block">
      <NavSection level="nested">
        {chats && (
          <NavItem
            active={false}
            height="slim"
            icon="add"
            label={wording.newChat}
            onPress={() => chatTiles.open(undefined, root)}
          />
        )}
        {chats && (
          <NavItem
            active={searching}
            height="slim"
            icon="search"
            label={wording.search}
            onPress={() => setSearching(true)}
          />
        )}
        <NavItem
          active={false}
          height="slim"
          icon="newProject"
          label={wording.newProject}
          onPress={onNewProject}
        />
      </NavSection>
      {section('', (id) => chatTiles.open(id, root))}
      {searching && (
        <Palette label={wording.searchChats} onLeave={leave} onQuery={setQuery} query={query}>
          {section(query, (id) => {
            leave();
            chatTiles.open(id, root);
          })}
        </Palette>
      )}
    </NavSection>
  );
}
