import type { ReactElement } from 'react';
import { Checkbox } from '../../../design-system/primitives/checkbox.primitive';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { HoverCard } from '../../../design-system/primitives/hover-card.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { SandboxContainer } from '../../../../../shared/schemas/sandbox.schema';
import { useContainers } from '../hooks/use-containers.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * Um serviço numa linha: à esquerda, a caixa de subir na próxima vez e o nome (com "dependência",
 * se sobe porque um marcado depende dele); à direita, o ponto de no ar e, no ar, o botão de parar
 * só ele.
 */
function Row({
  container,
  onChoose,
  onHalt,
}: {
  readonly container: SandboxContainer;
  readonly onChoose: (chosen: boolean) => void;
  readonly onHalt: () => void;
}): ReactElement {
  const wording = useWording();
  const { name, chosen, needed, running } = container;
  return (
    <Stack align="center" direction="row" gap="small">
      <Checkbox checked={chosen} label={wording.chooseContainer(name)} onChange={onChoose} />
      <Text inline size="small" tone={chosen || needed ? 'muted' : 'faint'}>
        {name}
      </Text>
      {needed && (
        <Text inline size="small" tone="faint">
          {wording.neededContainer}
        </Text>
      )}
      <Spacer />
      <Dot
        label={running ? wording.containerUp : wording.containerDown}
        tone={running ? 'positive' : 'idle'}
      />
      {running && (
        <IconButton
          icon="stop"
          label={wording.stopContainer(name)}
          onPress={onHalt}
          shape="tiny"
          tone="raised"
        />
      )}
    </Stack>
  );
}

/**
 * Os serviços dos composes de um sandbox, na seção dele: as caixas dizem o que sobe na próxima
 * subida (desmarcar não para nada agora) e o botão de cada um no ar para só ele. Sem composes,
 * nada.
 */
export function ContainersComponent({ id }: { readonly id: string }): ReactElement | null {
  const wording = useWording();
  const { containers, choose, halt } = useContainers(id);
  if (containers.length === 0) return null;
  return (
    <Stack align="stretch" gap="tiny">
      <HoverCard content={wording.containersHint}>
        <Text inline size="small" tone="faint">
          {wording.containers}
        </Text>
      </HoverCard>
      {containers.map((container) => (
        <Row
          container={container}
          key={container.name}
          onChoose={(chosen) => void choose(container.name, chosen)}
          onHalt={() => void halt(container.name)}
        />
      ))}
    </Stack>
  );
}
