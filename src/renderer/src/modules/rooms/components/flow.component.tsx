import type { ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Choice } from '../../../design-system/primitives/choice.primitive';
import { Mascot } from '../../../design-system/primitives/mascot.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Link } from '../../../../../shared/schemas/room.schema';
import { useText } from '../../language/hooks/use-text.hook';
import type { PlanEditor } from '../hooks/use-plan.hook';
import { MemberComponent } from './member.component';

interface LinksProps {
  readonly from: Agent;
  readonly others: readonly Agent[];
  readonly kind: Link['kind'];
  readonly editor: PlanEditor;
}

/** As ligações de um agente de um tipo: o rótulo e o mascote de cada outro agente, ligado ou não. */
function Links({ from, others, kind, editor }: LinksProps): ReactElement {
  const text = useText();
  const label = kind === 'call' ? text.callLink : text.reportLink;
  return (
    <Stack direction="row" gap="hair">
      <Text inline size="small" tone="faint">
        {kind === 'call' ? text.calls : text.reportsTo}
      </Text>
      {others.map((to) => (
        <Choice
          key={to.slug}
          label={label(from.name, to.name)}
          onPress={() => editor.toggleLink(from.slug, to.slug, kind)}
          pressed={editor.hasLink(from.slug, to.slug, kind)}
        >
          <Mascot
            color={to.avatar?.color ?? 'yellow'}
            seed={to.slug}
            shape={to.avatar?.shape ?? 'classic'}
            size="small"
          />
        </Choice>
      ))}
    </Stack>
  );
}

export interface FlowProps {
  readonly agents: readonly Agent[];
  readonly editor: PlanEditor;
}

/**
 * O fluxo da sala, um agente por linha: quais outros ele pode chamar e a quais ele manda relatos.
 * Cada mascote é uma ligação, que liga ou desliga ao clicar.
 */
export function FlowComponent({ agents, editor }: FlowProps): ReactElement {
  const text = useText();
  const members = agents.filter((agent) => editor.plan.members.includes(agent.slug));
  return (
    <Field title={text.flow}>
      {members.length < 2 && (
        <Text size="small" tone="faint">
          {text.flowNeedsTwo}
        </Text>
      )}
      {members.length >= 2 && (
        <Card>
          {members.map((agent) => {
            const others = members.filter((other) => other.slug !== agent.slug);
            return (
              <Row key={agent.slug}>
                <MemberComponent agent={agent} />
                <Spacer />
                <Links editor={editor} from={agent} kind="call" others={others} />
                <Links editor={editor} from={agent} kind="report" others={others} />
              </Row>
            );
          })}
        </Card>
      )}
    </Field>
  );
}
