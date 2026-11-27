import type { ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useText } from '../../language/hooks/use-text.hook';
import type { PlanEditor } from '../hooks/use-plan.hook';
import { MemberComponent } from './member.component';

export interface MembersProps {
  readonly agents: readonly Agent[];
  readonly editor: PlanEditor;
}

/** Os agentes que podem entrar na sala, um por linha: adicionar ou tirar, e quem lidera. */
export function MembersComponent({ agents, editor }: MembersProps): ReactElement {
  const text = useText();
  const { plan } = editor;
  return (
    <Field title={text.members}>
      {agents.length === 0 && (
        <Text size="small" tone="faint">
          {text.needAgents}
        </Text>
      )}
      {agents.length > 0 && (
        <Card>
          {agents.map((agent) => {
            const member = plan.members.includes(agent.slug);
            return (
              <Row key={agent.slug}>
                <MemberComponent agent={agent} />
                <Spacer />
                {member && plan.lead === agent.slug && (
                  <Text inline size="small" tone="muted">
                    {text.lead}
                  </Text>
                )}
                {member && plan.lead !== agent.slug && (
                  <Button onPress={() => editor.makeLead(agent.slug)} variant="quiet">
                    {text.makeLead}
                  </Button>
                )}
                <Button
                  onPress={() => editor.toggleMember(agent.slug)}
                  variant={member ? 'secondary' : 'primary'}
                >
                  {member ? text.leave : text.join}
                </Button>
              </Row>
            );
          })}
        </Card>
      )}
    </Field>
  );
}
