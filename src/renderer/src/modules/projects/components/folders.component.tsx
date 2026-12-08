import { useState, type ReactElement } from 'react';
import type { ContextFolder } from '../../../../../shared/schemas/project.schema';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Folders } from '../hooks/use-folders.hook';
import { useWording } from '../hooks/use-wording.hook';

type Settle = (asked: Promise<{ readonly message: string } | undefined>) => void;

/** Num repositório que é pasta de outro contexto: de qual, onde ele está aqui e o botão de ir para lá. */
function PrimaryComponent({
  primary,
  folders,
  settle,
}: {
  readonly primary: ContextFolder;
  readonly folders: Folders;
  readonly settle: Settle;
}): ReactElement {
  const wording = useWording();
  return (
    <>
      <Text size="small" tone="muted">
        {wording.memberOf(primary.name)}
      </Text>
      <Stack direction="row" gap="small">
        <Icon name="folder" size="small" tone="faint" />
        <Text inline>{primary.name}</Text>
        <Text inline size="small" tone={primary.path === null ? 'danger' : 'faint'}>
          {primary.path ?? wording.notHere}
        </Text>
        <Spacer />
        {primary.path !== null && (
          <Button onPress={() => settle(folders.openPrimary())} variant="secondary">
            {wording.openPrimary}
          </Button>
        )}
      </Stack>
    </>
  );
}

/** A confirmação na própria linha da pasta: o que muda, cancelar e o botão que faz. */
function ConfirmComponent({
  hint,
  action,
  onCancel,
  onConfirm,
}: {
  readonly hint: string;
  readonly action: string;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}): ReactElement {
  const wording = useWording();
  return (
    <Stack direction="row" gap="small">
      <Text size="small" tone="muted">
        {hint}
      </Text>
      <Spacer />
      <Button onPress={onCancel} variant="quiet">
        {wording.cancel}
      </Button>
      <Button onPress={onConfirm} variant="primary">
        {action}
      </Button>
    </Stack>
  );
}

/**
 * Uma pasta do contexto: onde está, indicar onde (sem lugar), tornar principal e tirar, os dois
 * últimos com a confirmação na própria linha.
 */
function FolderComponent({
  folder,
  folders,
  settle,
}: {
  readonly folder: ContextFolder;
  readonly folders: Folders;
  readonly settle: Settle;
}): ReactElement {
  const wording = useWording();
  const [asking, setAsking] = useState<'promote' | 'detach' | undefined>();
  const { path } = folder;
  return (
    <Stack align="stretch" gap="tiny">
      <Stack direction="row" gap="small">
        <Icon name="folder" size="small" tone="faint" />
        <Text inline>{folder.name}</Text>
        <Text inline size="small" tone={path === null ? 'danger' : 'faint'}>
          {path ?? wording.notHere}
        </Text>
        <Spacer />
        {path === null && (
          <Button onPress={() => settle(folders.attach(wording.locate))} variant="secondary">
            {wording.locate}
          </Button>
        )}
        {path !== null && asking === undefined && (
          <Button onPress={() => setAsking('promote')} variant="quiet">
            {wording.promoteFolder}
          </Button>
        )}
        {asking === undefined && (
          <IconButton
            icon="close"
            label={wording.detachFolder(folder.name)}
            onPress={() => setAsking('detach')}
            shape="tiny"
          />
        )}
      </Stack>
      {path !== null && asking === 'promote' && (
        <ConfirmComponent
          action={wording.promoteFolder}
          hint={wording.promoteHint(folder.name)}
          onCancel={() => setAsking(undefined)}
          onConfirm={() => settle(folders.promote(path))}
        />
      )}
      {asking === 'detach' && (
        <ConfirmComponent
          action={wording.detach}
          hint={wording.detachHint(folder.name)}
          onCancel={() => setAsking(undefined)}
          onConfirm={() => settle(folders.detach(folder.remote))}
        />
      )}
    </Stack>
  );
}

/**
 * As outras pastas do contexto do projeto, nas configurações dele: cada repositório com onde está
 * nesta máquina (ou o botão de indicar onde, quando não se sabe), o de torná-lo o principal (com a
 * confirmação na própria linha) e o de tirar do contexto; embaixo, o de juntar outra pasta. A lista
 * é do time (fica no `verbo.yaml`); onde cada uma está, de cada um. Um repositório que virou pasta de
 * outro contexto mostra só o principal dele.
 */
export function FoldersComponent({ folders }: { readonly folders: Folders }): ReactElement {
  const wording = useWording();
  const [error, setError] = useState<string | undefined>();
  const settle: Settle = (asked) => void asked.then((failure) => setError(failure?.message));
  const ready = folders.state.status === 'ready' ? folders.state : undefined;
  const primary = ready?.primary ?? null;
  return (
    <Stack align="stretch" gap="tiny">
      <Text size="small" tone="faint">
        {wording.contextFolders}
      </Text>
      {primary !== null && <PrimaryComponent folders={folders} primary={primary} settle={settle} />}
      {primary === null && (
        <>
          <Text size="small" tone="muted">
            {wording.contextFoldersHint}
          </Text>
          {(ready?.folders ?? []).map((folder) => (
            <FolderComponent
              folder={folder}
              folders={folders}
              key={folder.remote}
              settle={settle}
            />
          ))}
          <Stack direction="row" gap="small">
            <Button
              onPress={() => settle(folders.attach(wording.attachFolder))}
              variant="secondary"
            >
              {wording.attachFolder}
            </Button>
          </Stack>
        </>
      )}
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
