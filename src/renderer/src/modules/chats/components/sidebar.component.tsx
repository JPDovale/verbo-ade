import type { ReactElement } from 'react';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { NavSection } from '../../../design-system/primitives/nav-section.primitive';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import { useText } from '../../language/hooks/use-text.hook';
import type { Activity } from '../hooks/use-activity.hook';
import { useWording } from '../hooks/use-wording.hook';

export interface SidebarProps {
  readonly chats: readonly Chat[];
  /** Os chats abertos nas janelas (`undefined`: o começo de um chat novo está aberto). */
  readonly opened: readonly (string | undefined)[];
  /** O que os chats estão fazendo: cada um aparece na seção do que faz. */
  readonly activity: Activity;
  /** Abre um chat; sem id, começa um novo. */
  readonly onOpen: (id?: string) => void;
}

/** As seções pelo que o chat faz, na ordem da barra (cada chat só na primeira que lhe cabe). */
const GROUPS = ['asking', 'working', 'unread'] as const;

type Group = (typeof GROUPS)[number];

/** A seção do chat pelo que ele faz agora (nenhuma: fica em Chats). */
function groupOf(activity: Activity, id: string): Group | undefined {
  return GROUPS.find((group) => activity[group].includes(id));
}

/** Um chat na barra: a marca do provedor, o título e, embaixo, o modelo. */
function Item({
  chat,
  opened,
  onOpen,
}: {
  readonly chat: Chat;
  readonly opened: SidebarProps['opened'];
  readonly onOpen: SidebarProps['onOpen'];
}): ReactElement {
  const wording = useWording();
  return (
    <NavItem
      active={opened.includes(chat.id)}
      detail={chat.runtime.model}
      height="roomy"
      label={chat.title.trim() || wording.untitled}
      leading={<Brand name={chat.runtime.provider} size="large" />}
      onPress={() => onOpen(chat.id)}
    />
  );
}

/**
 * Os chats na barra lateral da seção, no mesmo card dos agentes. Em cima, pelo que fazem agora: os
 * que precisam de aprovação, os que estão trabalhando e os não lidos; depois, os outros, do mais
 * novo ao mais velho, com o "+" de começar outro (o chat novo aberto aparece no topo, destacado).
 */
export function SidebarComponent({ chats, opened, activity, onOpen }: SidebarProps): ReactElement {
  const text = useText();
  const wording = useWording();
  const titles: Readonly<Record<Group, string>> = {
    asking: wording.asking,
    working: wording.busy,
    unread: wording.unread,
  };
  const rest = chats.filter((chat) => groupOf(activity, chat.id) === undefined);
  return (
    <>
      {GROUPS.map((group) => {
        const members = chats.filter((chat) => groupOf(activity, chat.id) === group);
        if (members.length === 0) return null;
        return (
          <NavSection key={group} title={titles[group]}>
            {members.map((chat) => (
              <Item chat={chat} key={chat.id} onOpen={onOpen} opened={opened} />
            ))}
          </NavSection>
        );
      })}
      <NavSection
        action={
          <IconButton icon="add" label={wording.newChat} onPress={() => onOpen()} shape="small" />
        }
        title={text.chats}
      >
        {opened.includes(undefined) && (
          <NavItem
            active
            height="roomy"
            label={wording.newChat}
            leading={<Icon name="chats" size="large" />}
            onPress={() => onOpen()}
          />
        )}
        {rest.map((chat) => (
          <Item chat={chat} key={chat.id} onOpen={onOpen} opened={opened} />
        ))}
      </NavSection>
    </>
  );
}
