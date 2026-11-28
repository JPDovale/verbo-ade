import type { ReactElement } from 'react';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import type { Github } from '../hooks/use-github.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * O GitHub nas conexões: a marca, o botão de conectar (que abre a janela do login ao lado) e as
 * contas desta máquina, uma por linha, pelo login do GitHub.
 */
export function GithubComponent({ github }: { readonly github: Github }): ReactElement {
  const text = useText();
  const wording = useWording();
  const { state } = github;
  const accounts = state.status === 'ready' ? state.accounts : [];
  return (
    <Card>
      <Row>
        <Brand name="github" />
        <Text inline>{wording.github}</Text>
        <Spacer />
        {accounts.length === 0 ? (
          <Button icon="add" onPress={github.connect}>
            {text.connect}
          </Button>
        ) : (
          <IconButton
            icon="add"
            label={text.connectAnother}
            onPress={github.connect}
            shape="small"
          />
        )}
      </Row>
      {accounts.length === 0 && state.status !== 'failed' && (
        <Text size="small" tone="muted">
          {wording.githubHint}
        </Text>
      )}
      {state.status === 'failed' && (
        <Text size="small" tone="danger">
          {state.error.message}
        </Text>
      )}
      {accounts.map((account) => (
        <Row key={account.id}>
          <Dot label={text.connected} tone="positive" />
          <Text inline size="small">
            {account.login}
          </Text>
          <Spacer />
          <IconButton
            icon="remove"
            label={text.remove}
            onPress={() => void github.remove(account.id)}
            shape="small"
            tone="danger"
          />
        </Row>
      ))}
    </Card>
  );
}
