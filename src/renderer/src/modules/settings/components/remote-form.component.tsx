import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import type { AppError } from '../../../../../shared/kernel/error';
import type { RemoteForm } from '../hooks/use-servers.hook';
import { useMachineWording } from '../hooks/use-machine-wording.hook';

const BLANK: RemoteForm = { name: '', address: '', code: '' };

const FIELDS = ['name', 'address', 'code'] as const;

export interface RemoteFormProps {
  /** Pareia com o servidor: o erro, se não deu (o formulário fica e o mostra). */
  readonly onAdd: (form: RemoteForm) => Promise<AppError | undefined>;
  readonly onClose: () => void;
}

/**
 * Um servidor remoto (uma VM, outra máquina da rede privada), numa linha do Card: o nome, o
 * endereço e o código de pareamento gerado nele. Adicionar pareia e fecha; o erro fica na tela.
 */
export function RemoteFormComponent({ onAdd, onClose }: RemoteFormProps): ReactElement {
  const wording = useMachineWording();
  const [form, setForm] = useState<RemoteForm>(BLANK);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const filled = FIELDS.every((field) => form[field].trim() !== '');
  const submit = (): void => {
    setSending(true);
    void onAdd(form).then((failure) => {
      setSending(false);
      setError(failure?.message ?? '');
      if (!failure) onClose();
    });
  };
  return (
    <Row>
      <Stack align="stretch" fill gap="small">
        <Text size="small">{wording.addRemote}</Text>
        {FIELDS.map((field, index) => (
          <Field key={field} title={wording[field]}>
            <TextField
              focused={index === 0}
              label={wording[field]}
              onChange={(value) => setForm((current) => ({ ...current, [field]: value }))}
              value={form[field]}
            />
          </Field>
        ))}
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
            disabled={!filled || sending}
            icon={sending ? 'loading' : 'add'}
            onPress={submit}
            variant="primary"
          >
            {wording.add}
          </Button>
        </Stack>
      </Stack>
    </Row>
  );
}
