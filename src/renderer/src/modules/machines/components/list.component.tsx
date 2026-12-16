import type { ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Link } from '../hooks/use-link.hook';
import type { Fleet } from '../hooks/use-fleet.hook';
import { useRemotes } from '../hooks/use-remotes.hook';
import { useWording } from '../hooks/use-wording.hook';
import { RemoteComponent } from './remote.component';

export interface ListProps {
  readonly machines: Pick<Fleet, 'status' | 'list' | 'several' | 'reload'>;
  /** O fluxo de ligar uma máquina (a janela dele abre ao lado). */
  readonly link: Link;
}

/**
 * A página Máquinas das Configurações: um cartão com a frase do que ela é e as máquinas ligadas a
 * este app, esta primeiro e depois cada remota, com o estado de cada uma e as ações; embaixo, o botão
 * de adicionar uma, que abre o fluxo numa janela ao lado (o mesmo que confere a chave de uma já
 * ligada). A lista é sempre a do servidor desta máquina, seja qual for a máquina em foco. Sem ninguém que diga as máquinas (o modo web), só a
 * frase de que não dá para ligar uma por ali.
 */
export function ListComponent({ machines, link }: ListProps): ReactElement {
  const wording = useWording();
  const remotes = useRemotes(machines.reload);
  const available = machines.status !== 'unavailable';
  const here = machines.list.find((machine) => machine.local)?.server?.version;
  return (
    <Stack align="stretch" gap="small">
      <Card>
        <Row>
          <Text size="small" tone="muted">
            {wording.intro}
          </Text>
        </Row>
        {machines.list.map((machine) => (
          <RemoteComponent
            key={machine.id}
            machine={machine}
            onCheck={link.check}
            remotes={remotes}
            version={here}
          />
        ))}
        {machines.status === 'ready' && !machines.several && (
          <Row>
            <Text size="small" tone="faint">
              {wording.noRemotes}
            </Text>
          </Row>
        )}
        {!available && (
          <Row>
            <Text size="small" tone="faint">
              {wording.unavailable}
            </Text>
          </Row>
        )}
        {remotes.error !== undefined && (
          <Row>
            <Text size="small" tone="danger">
              {remotes.error}
            </Text>
          </Row>
        )}
      </Card>
      {available && (
        <Stack direction="row" gap="small">
          <Button icon="add" onPress={link.start}>
            {wording.addMachine}
          </Button>
        </Stack>
      )}
    </Stack>
  );
}
