import { useState, type ReactElement } from 'react';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Dialog } from '../../../design-system/primitives/dialog.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Link } from '../../../design-system/primitives/link.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import type { Connect, ConnectState } from '../hooks/use-connect.hook';

const NAMES = { 'claude-code': 'Claude Code', codex: 'Codex' } as const;

type Open = Exclude<ConnectState, { readonly step: 'closed' }>;

function Failure({ message }: { readonly message: string | undefined }): ReactElement | null {
  return message ? (
    <Text size="small" tone="danger">
      {message}
    </Text>
  ) : null;
}

/** Uma linha: o campo e o botão que envia o que foi digitado. */
function Entry({
  label,
  action,
  onSubmit,
}: {
  readonly label: string;
  readonly action: string;
  readonly onSubmit: (value: string) => void;
}): ReactElement {
  const [value, setValue] = useState('');
  const submit = () => {
    if (value.trim() !== '') onSubmit(value.trim());
  };
  return (
    <Stack direction="row" gap="small">
      <TextField focused label={label} onChange={setValue} onSubmit={submit} value={value} />
      <Button disabled={value.trim() === ''} onPress={submit} variant="primary">
        {action}
      </Button>
    </Stack>
  );
}

/** O passo do diálogo: abrindo o login, acompanhando-o no navegador, ou o erro. */
function Step({ state, connect }: { readonly state: Open; readonly connect: Connect }) {
  if (state.step === 'starting')
    return (
      <Stack direction="row" gap="small">
        <Icon name="loading" size="small" tone="accent" />
        <Text size="small" tone="muted">
          Abrindo o login…
        </Text>
      </Stack>
    );
  if (state.step === 'browser')
    return (
      <Stack align="stretch" gap="small">
        <Stack direction="row" gap="small">
          <Icon name="loading" size="small" tone="accent" />
          <Text size="small" tone="muted">
            Continue no navegador
          </Text>
          <Spacer />
          <Link href={state.url}>Abrir de novo</Link>
        </Stack>
        {state.needsCode && <Entry action="Enviar" label="Código" onSubmit={connect.sendCode} />}
        <Failure message={state.error} />
      </Stack>
    );
  return (
    <Stack align="stretch" gap="small">
      <Failure message={state.message} />
      <Button onPress={() => connect.open(state.provider)}>Tentar de novo</Button>
    </Stack>
  );
}

/** O diálogo de conectar uma conta de um harness. */
export function ConnectDialogComponent({
  connect,
}: {
  readonly connect: Connect;
}): ReactElement | null {
  const { state } = connect;
  if (state.step === 'closed') return null;
  const name = NAMES[state.provider];
  return (
    <Dialog label={`Conectar ${name}`} onClose={connect.close}>
      <Stack direction="row" gap="small">
        <Brand name={state.provider} size="small" />
        <Text inline>{name}</Text>
        <Spacer />
        <IconButton icon="close" label="Fechar" onPress={connect.close} shape="small" />
      </Stack>
      <Step connect={connect} key={state.step} state={state} />
    </Dialog>
  );
}
