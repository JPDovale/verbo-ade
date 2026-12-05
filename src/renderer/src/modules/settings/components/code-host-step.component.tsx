import type { ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Link } from '../../../design-system/primitives/link.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import type { CodeHostConnection } from '../hooks/use-code-host.hook';
import { useWording } from '../hooks/use-wording.hook';

/** Uma linha de espera: o ícone girando e o que está acontecendo. */
function Waiting({ label }: { readonly label: string }): ReactElement {
  return (
    <Stack direction="row" gap="small">
      <Icon name="loading" size="small" tone="accent" />
      <Text size="small" tone="muted">
        {label}
      </Text>
    </Stack>
  );
}

/**
 * O login de uma conta da hospedagem do código, numa janela ao lado das conexões: abrindo o login; o
 * código que a pessoa digita na página da hospedagem (com o link para abri-la), esperando ela entrar;
 * ou o erro.
 */
export function CodeHostStepComponent({
  connection,
}: {
  readonly connection: CodeHostConnection;
}): ReactElement | null {
  const text = useText();
  const wording = useWording();
  const { flow } = connection;
  const label = connection.host?.label ?? '';
  if (flow.step === 'closed') return null;
  if (flow.step === 'starting') return <Waiting label={text.openingLogin} />;
  if (flow.step === 'device')
    return (
      <Stack align="stretch" gap="small">
        <Text size="small" tone="muted">
          {wording.typeCode(label)}
        </Text>
        <Text size="heading">{flow.code}</Text>
        <Link href={flow.url}>{wording.openHost(label)}</Link>
        <Waiting label={wording.waitingHost(label)} />
      </Stack>
    );
  return (
    <Stack align="stretch" gap="small">
      <Text size="small" tone="danger">
        {flow.message}
      </Text>
      <Button onPress={connection.connect}>{text.tryAgain}</Button>
    </Stack>
  );
}
