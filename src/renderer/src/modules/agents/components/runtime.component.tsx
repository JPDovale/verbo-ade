import { useState, type ReactElement } from 'react';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useRuntimeLabel } from '../hooks/use-runtime-label.hook';
import type { Mine } from '../../projects/hooks/use-mine.hook';
import { useWording } from '../../projects/hooks/use-wording.hook';

/**
 * O que vale só para a pessoa, embaixo da caixa do prompt de um agente do projeto: o runtime dela,
 * quando ela trocou o padrão (com o voltar ao padrão), ou o aviso de que o git não diz quem ela é
 * (sem isso, não há conta a escolher). Sem nada disso, nada aparece.
 */
export function RuntimeComponent({
  agent,
  mine,
}: {
  readonly agent: Agent;
  /** O arquivo da pessoa no projeto do agente. */
  readonly mine: Mine;
}): ReactElement | null {
  const wording = useWording();
  const label = useRuntimeLabel();
  const [error, setError] = useState<string | undefined>();
  if (mine.state.status !== 'ready') return null;
  const { person } = mine.state;
  const own = mine.state.runtimes[agent.slug];
  if (person === null)
    return (
      <Text size="small" tone="faint">
        {wording.noPersonHint}
      </Text>
    );
  if (!own) return null;
  return (
    <Stack align="stretch" gap="tiny">
      <Stack direction="row" gap="small">
        <Text inline size="small" tone="muted">
          {wording.yours}
        </Text>
        <Brand name={own.provider} size="small" />
        <Text inline size="small" tone="faint">
          {label.summaryOf(own)}
        </Text>
        <Button
          onPress={() =>
            void mine.choose(agent.slug, null).then((failed) => setError(failed?.message))
          }
          variant="quiet"
        >
          {wording.backToDefault}
        </Button>
      </Stack>
      {error !== undefined && (
        <Text size="small" tone="danger">
          {error}
        </Text>
      )}
    </Stack>
  );
}
