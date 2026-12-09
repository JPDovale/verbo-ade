import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { MachineLimits } from '../../../../../shared/schemas/machine.schema';
import { useLimits } from '../hooks/use-limits.hook';
import { useWording } from '../hooks/use-wording.hook';

/** Os limites da página, na ordem dela, com os números oferecidos (todos no intervalo de cada um). */
const KINDS = [
  { id: 'tests', choices: [1, 2, 3, 4, 6, 8] },
  { id: 'sandboxes', choices: [1, 2, 3, 4, 6, 8] },
  { id: 'commands', choices: [1, 2, 4, 8, 16, 32, 64] },
] as const;

type Kind = (typeof KINDS)[number];

/** A escolha de "sem limite". */
const NONE = 'none';

/** As escolhas de um limite: sem limite e os números (com o gravado, quando é outro). */
function choicesOf(kind: Kind, current: number | null): string[] {
  const numbers = new Set<number>(current === null ? kind.choices : [...kind.choices, current]);
  return [NONE, ...[...numbers].toSorted((one, other) => one - other).map(String)];
}

/** Um limite: "Sem limite" ou um número, gravado na hora em que muda. */
function Limit({
  kind,
  limits,
  onChoose,
}: {
  readonly kind: Kind;
  readonly limits: MachineLimits;
  readonly onChoose: (limit: number | null) => void;
}): ReactElement {
  const wording = useWording();
  const current = limits[kind.id];
  const name = (id: string): string => (id === NONE ? wording.machine.none : id);
  const label = wording.machine[kind.id];
  return (
    <Field title={label}>
      <Stack direction="row">
        <Dropdown
          items={choicesOf(kind, current).map((id) => ({
            id,
            content: <Text inline>{name(id)}</Text>,
          }))}
          label={label}
          onChoose={(id) => onChoose(id === NONE ? null : Number(id))}
          selected={current === null ? NONE : String(current)}
          value={<Text inline>{name(current === null ? NONE : String(current))}</Text>}
        />
      </Stack>
    </Field>
  );
}

/**
 * A página Máquina: quantas execuções de testes, sandboxes no ar e comandos da fila rodam ao mesmo
 * tempo nesta máquina, somando todos os projetos. Cada um é "Sem limite" ou um número, gravado ao
 * mudar; um erro de gravação aparece embaixo.
 */
export function MachineComponent(): ReactElement {
  const wording = useWording();
  const { state, save } = useLimits();
  const [error, setError] = useState<string | null>(null);
  if (state.status === 'loading')
    return (
      <Text size="small" tone="faint">
        {wording.machine.loading}
      </Text>
    );
  if (state.status === 'failed')
    return (
      <Text size="small" tone="danger">
        {state.message}
      </Text>
    );
  const { limits } = state;
  const choose = async (id: Kind['id'], limit: number | null): Promise<void> => {
    setError(await save({ ...limits, [id]: limit }));
  };
  return (
    <Card>
      <Stack align="stretch" gap="medium">
        <Text tone="muted">{wording.machine.intro}</Text>
        {KINDS.map((kind) => (
          <Limit
            key={kind.id}
            kind={kind}
            limits={limits}
            onChoose={(limit) => void choose(kind.id, limit)}
          />
        ))}
        {error !== null && (
          <Text size="small" tone="danger">
            {error}
          </Text>
        )}
      </Stack>
    </Card>
  );
}
