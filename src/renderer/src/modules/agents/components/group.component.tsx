import { useState, type ReactElement, type ReactNode } from 'react';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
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
  /**
   * Num contexto, junta outra pasta a ele; na pasta pessoal, abre uma pasta como um contexto novo (o
   * mesmo "Novo contexto" da faixa de contextos da barra de título).
   */
  readonly onNewFolder: () => void;
}

/** Uma pasta do grupo na barra: o nome, onde começa uma conversa nova e as pastas dos chats dela. */
interface Shelf {
  readonly name: string;
  readonly path: string;
  readonly folders: readonly string[];
}

/** O nome da pasta, pelo fim do caminho dela. */
function nameOf(path: string): string {
  return path.split(/[\\/]/).findLast((part) => part !== '') ?? path;
}

/**
 * As pastas do contexto na barra, cada uma com as pastas dos chats dela (a própria e as dos
 * sandboxes): primeiro a raiz, depois as outras pastas encontradas nesta máquina.
 */
function shelvesOf({ root, sandboxes, folders }: PlaceGroup): readonly Shelf[] {
  if (root === undefined) return [];
  return [
    { name: nameOf(root), path: root, folders: [root, ...sandboxes.map((one) => one.path)] },
    ...folders.map((folder) => ({
      name: folder.name,
      path: folder.path,
      folders: [folder.path, ...folder.sandboxes.map((one) => one.path)],
    })),
  ];
}

/** Cada pasta do contexto numa seção com o nome dela, o botão de conversa nova nela e as conversas. */
function ShelvesComponent({
  shelves,
  starts,
  chatTiles,
  section,
}: {
  readonly shelves: readonly Shelf[];
  /** Há conversas no lugar: cada pasta ganha o botão de começar uma nela. */
  readonly starts: boolean;
  readonly chatTiles: GroupProps['chatTiles'];
  /** As conversas da pasta (abrir uma a põe numa aba da pasta, marcada nela). */
  readonly section: (shelf: Shelf) => ReactNode;
}): ReactElement {
  const wording = useWording();
  return (
    <>
      {shelves.map((shelf) => (
        <NavSection
          action={
            starts && (
              <IconButton
                icon="add"
                label={wording.newChatIn(shelf.name)}
                onPress={() => chatTiles.open(undefined, shelf.path)}
                shape="tiny"
              />
            )
          }
          key={shelf.path}
          level="section"
          title={shelf.name}
        >
          {section(shelf)}
        </NavSection>
      ))}
    </>
  );
}

/**
 * O lugar escolhido na barra lateral (o nome dele fica na faixa de contextos da barra de título; as janelas dele,
 * na barra de atividades; o que anda nele, na barra de status): no topo, três botões discretos (nova
 * conversa ali, pesquisar as conversas, numa busca por cima do app, e juntar uma pasta ao contexto
 * ou, na pasta pessoal, abrir um contexto novo, como no +); embaixo, as conversas, em faixas.
 * Um projeto que é contexto de outras pastas divide as conversas por pasta (a raiz primeiro), cada uma com o botão de começar uma conversa nela: é ela
 * que diz de que repositório saem as worktrees e os sandboxes da conversa. A busca passa por todas.
 */
export function GroupComponent(props: GroupProps): ReactElement {
  const wording = useWording();
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const { group, chats, chatTiles, onNewFolder } = props;
  const { root } = group;
  const crew = useCrew(root, props.revision);
  const shelves = shelvesOf(group);
  const everywhere = root === undefined ? [undefined] : shelves.flatMap((shelf) => shelf.folders);
  const leave = (): void => {
    setSearching(false);
    setQuery('');
  };
  const section = (
    sought: string,
    open: (id?: string) => void,
    folders: readonly (string | undefined)[] = everywhere,
  ): ReactNode =>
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
          label={root === undefined ? wording.newContext : wording.newFolder}
          onPress={onNewFolder}
        />
      </NavSection>
      {shelves.length < 2 && section('', (id) => chatTiles.open(id, root))}
      {shelves.length > 1 && (
        <ShelvesComponent
          chatTiles={chatTiles}
          section={(shelf) => section('', (id) => chatTiles.open(id, shelf.path), shelf.folders)}
          shelves={shelves}
          starts={chats !== undefined}
        />
      )}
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
