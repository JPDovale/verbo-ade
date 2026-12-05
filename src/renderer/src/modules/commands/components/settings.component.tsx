import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Choice } from '../../../design-system/primitives/choice.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextArea } from '../../../design-system/primitives/text-area.primitive';
import type { CommandQueue } from '../../../../../shared/schemas/command.schema';
import { useWording } from '../hooks/use-wording.hook';

/** As escolhas de quantos rodam juntos (e a do arquivo, quando é outra). */
function slotsOf(current: number): number[] {
  return [...new Set([1, 2, 3, 4, current])].toSorted((one, other) => one - other);
}

/** Os padrões do texto: um por linha, sem as linhas vazias. */
function patternsOf(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export interface SettingsProps {
  /** A fila gravada do projeto. */
  readonly queue: CommandQueue;
  /** Grava: o erro, se não deu (`null`, se deu). */
  readonly onSave: (queue: CommandQueue) => Promise<string | null>;
}

/**
 * A configuração da fila de comandos de um projeto, no lugar (nada de modal): quantos rodam juntos e
 * os padrões dos comandos que esperam a vez, um por linha. Gravar escreve `.verbo/commands.yaml`.
 */
export function SettingsComponent({ queue, onSave }: SettingsProps): ReactElement {
  const wording = useWording();
  const [concurrency, setConcurrency] = useState(queue.concurrency);
  const [text, setText] = useState(queue.queued.join('\n'));
  const [saving, setSaving] = useState(false);
  const [outcome, setOutcome] = useState<{ readonly error: string | null } | undefined>();
  const save = async (): Promise<void> => {
    setSaving(true);
    const error = await onSave({ concurrency, queued: patternsOf(text) });
    setSaving(false);
    setOutcome({ error });
  };
  return (
    <Stack align="stretch" gap="medium">
      <Field title={wording.concurrency}>
        <Stack direction="row" gap="tiny" wrap>
          {slotsOf(queue.concurrency).map((slots) => (
            <Choice
              key={slots}
              label={`${wording.concurrency}: ${String(slots)}`}
              onPress={() => setConcurrency(slots)}
              pressed={concurrency === slots}
            >
              {String(slots)}
            </Choice>
          ))}
        </Stack>
        <Text size="small" tone="faint">
          {wording.concurrencyHint}
        </Text>
      </Field>
      <Field title={wording.queued}>
        <TextArea
          label={wording.queued}
          onChange={setText}
          placeholder={wording.example}
          value={text}
          variant="code"
        />
        <Text size="small" tone="faint">
          {wording.queuedHint}
        </Text>
      </Field>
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
