import type { ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Card } from '../../../design-system/primitives/card.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import { useText } from '../../language/hooks/use-text.hook';
import { MemberComponent } from './member.component';

export interface RoomProps {
  readonly room: Room;
  readonly agents: readonly Agent[];
  readonly onRemove: () => void;
}

/** Uma sala: o nome (e apagar), a missão, os agentes com o líder marcado, e cada ligação do fluxo, de mascote a mascote. */
export function RoomComponent({ room, agents, onRemove }: RoomProps): ReactElement {
  const text = useText();
  const agentOf = (slug: string): Agent[] => agents.filter((agent) => agent.slug === slug);
  const members = room.members.flatMap(agentOf);
  return (
    <>
      <Stack direction="row" gap="small">
        <Text size="heading">{room.name}</Text>
        <Spacer />
        <IconButton
          icon="remove"
          label={text.removeRoom}
          onPress={onRemove}
          shape="small"
          tone="danger"
        />
      </Stack>
      <Text tone={room.brief ? 'default' : 'faint'}>{room.brief || text.noBrief}</Text>
      <Field title={text.members}>
        <Card>
          {members.map((agent) => (
            <Row key={agent.slug}>
              <MemberComponent agent={agent} />
              <Spacer />
              {agent.slug === room.lead && (
                <Text inline size="small" tone="muted">
                  {text.lead}
                </Text>
              )}
            </Row>
          ))}
        </Card>
      </Field>
      <Field title={text.flow}>
        {room.links.length === 0 && (
          <Text size="small" tone="faint">
            {text.noLinks}
          </Text>
        )}
        {room.links.length > 0 && (
          <Card>
            {room.links.map((link) => (
              <Row key={`${link.from}>${link.to}:${link.kind}`}>
                {agentOf(link.from).map((agent) => (
                  <MemberComponent agent={agent} key={agent.slug} />
                ))}
                <Text inline size="small" tone="faint">
                  {(link.kind === 'call' ? text.calls : text.reportsTo).toLowerCase()}
                </Text>
                {agentOf(link.to).map((agent) => (
                  <MemberComponent agent={agent} key={agent.slug} />
                ))}
              </Row>
            ))}
          </Card>
        )}
      </Field>
    </>
  );
}
