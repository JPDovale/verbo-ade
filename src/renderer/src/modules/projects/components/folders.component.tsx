import { useState, type ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Folders } from '../hooks/use-folders.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * As outras pastas do contexto do projeto, nas configurações dele: cada repositório com onde está
 * nesta máquina (ou o botão de indicar onde, quando não se sabe) e o de tirar do contexto; embaixo,
 * o de juntar outra pasta. A lista é do time (fica no `verbo.yaml`); onde cada uma está, de cada um.
 */
export function FoldersComponent({ folders }: { readonly folders: Folders }): ReactElement {
  const wording = useWording();
  const [error, setError] = useState<string | undefined>();
  const settle = (asked: Promise<{ readonly message: string } | undefined>): void =>
    void asked.then((failure) => setError(failure?.message));
  const listed = folders.state.status === 'ready' ? folders.state.folders : [];
  return (
    <Stack align="stretch" gap="tiny">
      <Text size="small" tone="faint">
        {wording.contextFolders}
      </Text>
      <Text size="small" tone="muted">
        {wording.contextFoldersHint}
      </Text>
      {listed.map((folder) => (
        <Stack direction="row" gap="small" key={folder.remote}>
          <Icon name="folder" size="small" tone="faint" />
          <Text inline>{folder.name}</Text>
          <Text inline size="small" tone={folder.path === null ? 'danger' : 'faint'}>
            {folder.path ?? wording.notHere}
          </Text>
          <Spacer />
          {folder.path === null && (
            <Button onPress={() => settle(folders.attach(wording.locate))} variant="secondary">
              {wording.locate}
            </Button>
          )}
          <IconButton
            icon="close"
            label={wording.detachFolder(folder.name)}
            onPress={() => settle(folders.detach(folder.remote))}
            shape="tiny"
          />
        </Stack>
      ))}
      <Stack direction="row" gap="small">
        <Button onPress={() => settle(folders.attach(wording.attachFolder))} variant="secondary">
          {wording.attachFolder}
        </Button>
      </Stack>
      {error !== undefined && (
        <Text size="small" tone="danger">
          {error}
        </Text>
      )}
      {folders.state.status === 'failed' && (
        <Text size="small" tone="danger">
          {folders.state.error.message}
        </Text>
      )}
    </Stack>
  );
}
