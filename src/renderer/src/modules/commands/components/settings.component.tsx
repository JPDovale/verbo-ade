import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Segmented } from '../../../design-system/primitives/segmented.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { Tag } from '../../../design-system/primitives/tag.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import type { CommandQueue } from '../../../../../shared/schemas/command.schema';
import { useWording } from '../hooks/use-wording.hook';

/** As escolhas de quantos rodam juntos (e a do arquivo, quando é outra). */
function slotsOf(current: number): number[] {
  return [...new Set([1, 2, 3, 4, current])].toSorted((one, other) => one - other);
}

export interface SettingsProps {
  /** A fila gravada do projeto. */
  readonly queue: CommandQueue;
  /** Grava: o erro, se não deu (`null`, se deu). */
  readonly onSave: (queue: CommandQueue) => Promise<string | null>;
}

/** Os padrões que esperam a vez: cada um numa etiqueta com o x, e o campo de um novo (Enter põe). */
function Patterns({
  patterns,
  onChange,
}: {
  readonly patterns: readonly string[];
  readonly onChange: (patterns: readonly string[]) => void;
}): ReactElement {
  const wording = useWording();
  const [fresh, setFresh] = useState('');
  const add = (): void => {
    const pattern = fresh.trim();
    if (pattern !== '' && !patterns.includes(pattern)) onChange([...patterns, pattern]);
    setFresh('');
  };
  return (
    <Field title={wording.queued}>
      {patterns.length > 0 && (
        <Stack direction="row" gap="tiny" wrap>
          {patterns.map((pattern) => (
            <Tag
              key={pattern}
              onRemove={() => onChange(patterns.filter((other) => other !== pattern))}
              removeLabel={wording.removePattern(pattern)}
              value={pattern}
            />
          ))}
        </Stack>
      )}
      <TextField label={wording.newPattern} onChange={setFresh} onSubmit={add} value={fresh} />
      <Text size="small" tone="faint">
        {wording.queuedHint}
      </Text>
    </Field>
  );
}

/**
 * A configuração da fila de comandos de um projeto, no lugar (nada de modal): quantos rodam juntos,
 * numa escolha lado a lado, e os padrões dos comandos que esperam a vez, em etiquetas. Gravar
 * escreve `.verbo/commands.yaml`.
 */
export function SettingsComponent({ queue, onSave }: SettingsProps): ReactElement {
  const wording = useWording();
  const [concurrency, setConcurrency] = useState(queue.concurrency);
  const [patterns, setPatterns] = useState<readonly string[]>(queue.queued);
  const [saving, setSaving] = useState(false);
  const [outcome, setOutcome] = useState<{ readonly error: string | null } | undefined>();
  const save = async (): Promise<void> => {
    setSaving(true);
    const error = await onSave({ concurrency, queued: [...patterns] });
    setSaving(false);
    setOutcome({ error });
  };
  return (
    <Stack align="stretch" gap="medium">
      <Field title={wording.concurrency}>
        <Stack direction="row">
          <Segmented
            label={wording.concurrency}
            onChoose={(id) => setConcurrency(Number(id))}
            options={slotsOf(queue.concurrency).map((slots) => ({
              id: String(slots),
              name: String(slots),
            }))}
            selected={String(concurrency)}
          />
        </Stack>
      </Field>
      <Patterns onChange={setPatterns} patterns={patterns} />
      <Row>
        {outcome !== undefined && (
          <Text size="small" tone={outcome.error === null ? 'muted' : 'danger'}>
            {outcome.error ?? wording.saved}
          </Text>
        )}
        <Spacer />
        <Button disabled={saving} onPress={() => void save()} variant="primary">
          {wording.save}
        </Button>
      </Row>
    </Stack>
  );
}
