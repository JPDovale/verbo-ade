import type { ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Link } from '../../../design-system/primitives/link.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import type { Github } from '../hooks/use-github.hook';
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
 * O login de uma conta do GitHub, numa janela ao lado das conexões: abrindo o login; o código que a
 * pessoa digita na página do GitHub (com o link para abri-la), esperando ela entrar; ou o erro.
 */
export function GithubStepComponent({ github }: { readonly github: Github }): ReactElement | null {
  const text = useText();
  const wording = useWording();
  const { flow } = github;
  if (flow.step === 'closed') return null;
  if (flow.step === 'starting') return <Waiting label={text.openingLogin} />;
  if (flow.step === 'device')
    return (
      <Stack align="stretch" gap="small">
        <Text size="small" tone="muted">
          {wording.typeCode}
        </Text>
        <Text size="heading">{flow.code}</Text>
        <Link href={flow.url}>{wording.openGithub}</Link>
        <Waiting label={wording.waitingGithub} />
      </Stack>
    );
  return (
    <Stack align="stretch" gap="small">
      <Text size="small" tone="danger">
        {flow.message}
      </Text>
      <Button onPress={github.connect}>{text.tryAgain}</Button>
    </Stack>
  );
}
