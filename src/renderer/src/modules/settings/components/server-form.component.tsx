import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextArea } from '../../../design-system/primitives/text-area.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import type { AppError } from '../../../../../shared/kernel/error';
import type { McpForm } from '../hooks/use-mcps.hook';
import { useWording } from '../hooks/use-wording.hook';

const EMPTY: McpForm = { name: '', transport: 'http', command: '', env: '', url: '', headers: '' };

/**
 * Um servidor MCP que não está no catálogo, pelo endereço HTTP: o nome, a URL e os cabeçalhos (como o
 * de autorização). Adicionar valida tudo e mostra o que estiver errado; cancelar fecha.
 */
export function ServerFormComponent({
  onAdd,
  onClose,
}: {
  /** Acrescenta o servidor: o erro, se não deu (o formulário fica e o mostra). */
  readonly onAdd: (form: McpForm) => Promise<AppError | undefined>;
  readonly onClose: () => void;
}): ReactElement {
  const wording = useWording();
  const [form, setForm] = useState<McpForm>(EMPTY);
  const [error, setError] = useState('');
  const change = (patch: Partial<McpForm>): void =>
    setForm((current) => ({ ...current, ...patch }));
  const submit = (): void => {
    void onAdd(form).then((failure) => {
      setError(failure?.message ?? '');
      if (!failure) onClose();
    });
  };
  return (
    <Card>
      <Row>
        <Stack align="stretch" fill gap="small">
          <Text size="small">{wording.addHttp}</Text>
          <Field title={wording.serverName}>
            <TextField
              focused
              label={wording.serverName}
              onChange={(name) => change({ name })}
              value={form.name}
            />
          </Field>
          <Field title={wording.url}>
            <TextField label={wording.url} onChange={(url) => change({ url })} value={form.url} />
          </Field>
          <Field title={wording.headers}>
            <TextArea
              label={wording.headers}
              onChange={(headers) => change({ headers })}
              placeholder={wording.headersHint}
              value={form.headers}
            />
          </Field>
          {error !== '' && (
            <Text size="small" tone="danger">
              {error}
            </Text>
          )}
          <Stack direction="row" gap="small">
            <Spacer />
            <Button onPress={onClose} variant="quiet">
              {wording.cancel}
            </Button>
            <Button
              disabled={form.name.trim() === '' || form.url.trim() === ''}
              icon="add"
              onPress={submit}
              variant="primary"
            >
              {wording.add}
            </Button>
          </Stack>
        </Stack>
      </Row>
    </Card>
  );
}
