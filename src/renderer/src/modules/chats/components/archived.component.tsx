import { useState, type ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Grid } from '../../../design-system/primitives/grid.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Crew } from '../../agents/hooks/use-chat-tiles.hook';
import { useText } from '../../language/hooks/use-text.hook';
import { useFamily } from '../hooks/use-family.hook';
import { useWording } from '../hooks/use-wording.hook';
import { FaceComponent } from './face.component';

/** Quantas conversas arquivadas aparecem de cada vez. */
const PAGE = 12;

export interface ArchivedProps {
  /** Todos os chats (os delegados entram no rosto da conversa que os abriu). */
  readonly chats: readonly Chat[];
  /** As pastas do lugar (a raiz e as dos sandboxes dele; na pasta pessoal, `undefined`). */
  readonly folders: readonly (string | undefined)[];
  readonly crew: Crew;
  readonly onOpen: (id: string) => void;
}

/**
 * As conversas arquivadas de um lugar, na galeria dele: a mais recém-arquivada primeiro, cada uma
 * com o rosto, o título e quando foi arquivada, e algumas de cada vez (mais a cada clique). Abrir
 * uma a põe numa aba, onde dá para desarquivá-la.
 */
export function ArchivedComponent({ chats, folders, crew, onOpen }: ArchivedProps): ReactElement {
  const wording = useWording();
  const { locale } = useText();
  const [limit, setLimit] = useState(PAGE);
  const family = useFamily(chats);
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
  const archived = family.roots
    .filter((chat) => chat.archivedAt !== undefined && folders.includes(chat.project))
    .toSorted((one, other) => (other.archivedAt ?? '').localeCompare(one.archivedAt ?? ''));
  return (
    <Stack align="stretch" gap="small">
      <Text size="heading">{wording.archivedChats}</Text>
      {archived.length === 0 ? (
        <Text size="small" tone="faint">
          {wording.noArchived}
        </Text>
      ) : (
        <Grid>
          {archived.slice(0, limit).map((chat) => (
            <Card key={chat.id}>
              <NavItem
                active={false}
                detail={wording.archivedOn(day.format(Date.parse(chat.archivedAt ?? '')))}
                height="roomy"
                label={chat.title.trim() || wording.untitled}
                leading={
                  <FaceComponent
                    chat={chat}
                    crew={crew}
                    members={family.membersOf(chat.id)}
                    size="large"
                  />
                }
                onPress={() => onOpen(chat.id)}
              />
            </Card>
          ))}
        </Grid>
      )}
      {limit < archived.length && (
        <Stack align="start">
          <Button onPress={() => setLimit((before) => before + PAGE)} variant="quiet">
            {wording.moreArchived}
          </Button>
        </Stack>
      )}
    </Stack>
  );
}
