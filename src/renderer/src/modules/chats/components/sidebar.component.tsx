import type { ReactElement } from 'react';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { NavSection } from '../../../design-system/primitives/nav-section.primitive';
import { Sidebar } from '../../../design-system/primitives/sidebar.primitive';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import { useText } from '../../language/hooks/use-text.hook';
import { useWording } from '../hooks/use-wording.hook';

export interface SidebarProps {
  readonly chats: readonly Chat[];
  /** O chat aberto; sem nenhum, a janela mostra o começo de um chat novo. */
  readonly opened: string | undefined;
  readonly onNew: () => void;
  readonly onOpen: (id: string) => void;
}

/**
 * A barra lateral da seção: os chats, do mais novo ao mais velho, com o "+" de começar outro. Enquanto
 * nenhum está aberto, o chat novo aparece no topo, destacado.
 */
export function SidebarComponent({ chats, opened, onNew, onOpen }: SidebarProps): ReactElement {
  const text = useText();
  const wording = useWording();
  return (
    <Sidebar label={text.chats}>
      <NavSection
        action={<IconButton icon="add" label={wording.newChat} onPress={onNew} shape="small" />}
        title={text.chats}
      >
        {opened === undefined && (
          <NavItem active icon="chats" label={wording.newChat} onPress={onNew} />
        )}
        {chats.map((chat) => (
          <NavItem
            active={chat.id === opened}
            icon="chats"
            key={chat.id}
            label={chat.title.trim() || wording.untitled}
            onPress={() => onOpen(chat.id)}
          />
        ))}
      </NavSection>
    </Sidebar>
  );
}
