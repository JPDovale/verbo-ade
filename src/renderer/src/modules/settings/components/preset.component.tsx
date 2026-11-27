import { useState, type ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Logo } from '../../../design-system/primitives/logo.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import type { AppError } from '../../../../../shared/kernel/error';
import type { McpServer } from '../../../../../shared/schemas/mcp.schema';
import type { Preset } from '../hooks/use-catalog.hook';
import { useWording } from '../hooks/use-wording.hook';

export interface PresetProps {
  readonly preset: Preset;
  /** A conta já tem este servidor. */
  readonly installed: boolean;
  /** Conecta o servidor: o erro, se não deu. */
  readonly onInstall: (server: McpServer) => Promise<AppError | undefined>;
}

/** Os campos que o servidor pede (um token, uma pasta), e conectar quando os obrigatórios vieram. */
function Fields({
  preset,
  onDone,
  onInstall,
}: PresetProps & { readonly onDone: () => void }): ReactElement {
  const wording = useWording();
  const [values, setValues] = useState<Readonly<Record<string, string>>>({});
  const [error, setError] = useState('');
  const missing = preset.fields.some(
    (field) => !field.optional && (values[field.key] ?? '').trim() === '',
  );
  const connect = (): void => {
    void onInstall(preset.build(values)).then((failure) => {
      setError(failure?.message ?? '');
      if (!failure) onDone();
    });
  };
  return (
    <Stack align="stretch" fill gap="small">
      {preset.fields.map((field) => (
        <TextField
          key={field.key}
          label={field.label}
          onChange={(value) => setValues({ ...values, [field.key]: value })}
          onSubmit={connect}
          secret={field.secret}
          value={values[field.key] ?? ''}
        />
      ))}
      {error !== '' && (
        <Text size="small" tone="danger">
          {error}
        </Text>
      )}
      <Stack direction="row" gap="small">
        <Spacer />
        <Button onPress={onDone} variant="quiet">
          {wording.cancel}
        </Button>
        <Button disabled={missing} onPress={connect} variant="primary">
          {wording.connectServer}
        </Button>
      </Stack>
    </Stack>
  );
}

/** O que dá para fazer com o servidor: o visto (já está na conta) ou conectar. */
function Action({
  installed,
  onConnect,
}: {
  readonly installed: boolean;
  readonly onConnect: () => void;
}): ReactElement {
  const wording = useWording();
  if (!installed)
    return (
      <Button onPress={onConnect} variant="secondary">
        {wording.connectServer}
      </Button>
    );
  return (
    <Stack direction="row" gap="tiny">
      <Icon name="ok" size="small" tone="positive" />
      <Text inline size="small" tone="muted">
        {wording.installed}
      </Text>
    </Stack>
  );
}

/**
 * Um servidor do catálogo, num cartão da grade: o logotipo, o nome, o que ele faz e, embaixo,
 * conectar (ou o visto, se a conta já o tem). Os que pedem um token ou uma pasta abrem os campos ali
 * mesmo, no lugar do botão.
 */
export function PresetComponent(props: PresetProps): ReactElement {
  const { preset, installed, onInstall } = props;
  const [asking, setAsking] = useState(false);
  const connect = (): void => {
    if (preset.fields.length > 0) return setAsking(true);
    void onInstall(preset.build({}));
  };
  return (
    <Card>
      <Row>
        <Logo name={preset.id} />
        <Stack align="stretch" fill gap="none">
          <Text inline size="small">
            {preset.name}
          </Text>
          <Text size="small" tone="faint">
            {preset.description}
          </Text>
        </Stack>
      </Row>
      <Row>
        {asking && !installed ? (
          <Fields {...props} onDone={() => setAsking(false)} />
        ) : (
          <Action installed={installed} onConnect={connect} />
        )}
      </Row>
    </Card>
  );
}
