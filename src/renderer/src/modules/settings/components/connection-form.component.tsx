import { useState, type ReactElement } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Choice } from '../../../design-system/primitives/choice.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import type { NewConnection } from '../hooks/use-connections.hook';

type Provider = NewConnection['provider'];
type Auth = NewConnection['auth'];

const PROVIDERS = [
  { value: 'claude-code', label: 'Claude Code' },
  { value: 'codex', label: 'Codex' },
] as const;
const AUTHS = [
  { value: 'subscription', label: 'Assinatura' },
  { value: 'api-key', label: 'API key' },
] as const;

export interface ConnectionFormProps {
  readonly onAdd: (connection: NewConnection) => Promise<AppError | undefined>;
}

/** O que a conta nova vira: por assinatura (login depois) ou com a API key. */
function connectionOf(
  provider: Provider,
  auth: Auth,
  label: string,
  apiKey: string,
): NewConnection {
  return auth === 'api-key' ? { provider, auth, label, apiKey } : { provider, auth, label };
}

/** Uma conta nova de um harness: o provedor, o modo de login e um rótulo (e a chave, se for o caso). */
export function ConnectionFormComponent({ onAdd }: ConnectionFormProps): ReactElement {
  const [provider, setProvider] = useState<Provider>('claude-code');
  const [auth, setAuth] = useState<Auth>('subscription');
  const [label, setLabel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [error, setError] = useState<string>();
  const incomplete = label.trim() === '' || (auth === 'api-key' && apiKey === '');
  const submit = () =>
    void onAdd(connectionOf(provider, auth, label, apiKey)).then((failure) => {
      setError(failure?.message);
      if (!failure) setLabel('');
      setApiKey('');
    });
  return (
    <Stack align="start" gap="small">
      <Choice label="Harness" onChange={setProvider} options={PROVIDERS} value={provider} />
      <Choice label="Login" onChange={setAuth} options={AUTHS} value={auth} />
      <TextField
        label="Rótulo"
        onChange={setLabel}
        placeholder="Pessoal, Trabalho…"
        value={label}
      />
      {auth === 'api-key' && (
        <TextField label="API key" onChange={setApiKey} secret value={apiKey} />
      )}
      <Button disabled={incomplete} icon="add" onPress={submit} variant="primary">
        Adicionar conta
      </Button>
      {error && <Text tone="muted">{error}</Text>}
    </Stack>
  );
}
