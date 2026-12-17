import { useState, type ReactElement } from 'react';
import { Window } from '../../../design-system/patterns/window.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import type { Browsed } from '../../../../../shared/schemas/remote.schema';
import { useText } from '../../language/hooks/use-text.hook';
import { useBrowse, type Browse } from '../hooks/use-browse.hook';
import { useWording } from '../hooks/use-wording.hook';

export interface PickerProps {
  /** Para que é a pasta (o mesmo título que o diálogo do sistema levaria). */
  readonly title: string;
  /** O nome da máquina cujas pastas aparecem (a em foco). */
  readonly machine: string;
  readonly onChoose: (path: string) => void;
  readonly onCancel: () => void;
}

/** As pastas de dentro da pasta à mostra: entrar numa é ir para ela; as que são repositório git, marcadas. */
function Folders({
  browsed,
  onVisit,
}: {
  readonly browsed: Browsed;
  readonly onVisit: (path: string) => void;
}): ReactElement {
  const { picker } = useWording();
  if (browsed.folders.length === 0)
    return (
      <Text size="small" tone="faint">
        {picker.empty}
      </Text>
    );
  return (
    <Stack align="stretch" gap="hair">
      {browsed.folders.map((folder) => (
        <NavItem
          accessory={
            folder.repository ? (
              <Text inline size="small" tone="faint">
                {picker.repository}
              </Text>
            ) : undefined
          }
          active={false}
          height="slim"
          icon={folder.repository ? 'worktree' : 'folder'}
          key={folder.path}
          label={folder.name}
          onPress={() => onVisit(folder.path)}
          whole
        />
      ))}
    </Stack>
  );
}

/** O caminho: o botão de subir, o campo (a pasta à mostra, ou o que a pessoa digita) e o de ir até ele. */
function Path({
  browsed,
  typed,
  onType,
  onVisit,
}: {
  readonly browsed: Browsed | undefined;
  /** O que a pessoa digitou no campo (`undefined`: o campo segue a pasta à mostra). */
  readonly typed: string | undefined;
  readonly onType: (typed: string) => void;
  readonly onVisit: (path: string) => void;
}): ReactElement {
  const { picker } = useWording();
  const shown = typed ?? browsed?.path ?? '';
  const path = shown.trim();
  const parent = browsed?.parent ?? null;
  const go = (): void => {
    if (path !== '') onVisit(path);
  };
  return (
    <Stack direction="row" gap="small">
      <IconButton
        disabled={parent === null}
        icon="parent"
        label={picker.up}
        onPress={() => {
          if (parent !== null) onVisit(parent);
        }}
        shape="small"
      />
      <TextField focused label={picker.path} onChange={onType} onSubmit={go} value={shown} />
      <Button disabled={path === '' || path === browsed?.path} onPress={go}>
        {picker.go}
      </Button>
    </Stack>
  );
}

/**
 * O que a janela do seletor mostra embaixo do caminho: a espera (a cada pasta pedida: pelo `ssh` ela
 * se sente), o erro, as pastas e, quando a pasta tem mais do que as que vieram, o aviso de que a
 * lista está cortada.
 */
function Listing({
  browse,
  onVisit,
}: {
  readonly browse: Browse;
  readonly onVisit: (path: string) => void;
}): ReactElement {
  const { picker } = useWording();
  const { browsed } = browse;
  return (
    <>
      {browse.loading && (
        <Stack direction="row" gap="small">
          <Icon name="loading" size="small" tone="accent" />
          <Text size="small" tone="faint">
            {picker.loading}
          </Text>
        </Stack>
      )}
      {browse.error !== undefined && (
        <Text size="small" tone="danger">
          {browse.error}
        </Text>
      )}
      {browsed !== undefined && <Folders browsed={browsed} onVisit={onVisit} />}
      {browsed?.truncated === true && (
        <Text size="small" tone="faint">
          {picker.truncated}
        </Text>
      )}
    </>
  );
}

/**
 * O seletor de pastas do app, numa janela ao lado: quando a máquina em foco é remota, o diálogo do
 * sistema só enxerga o disco deste aparelho, então a pessoa navega as pastas de lá por aqui. Começa
 * na pasta pessoal da máquina; o campo mostra o caminho da pasta à mostra e aceita um digitado (Enter
 * ou Ir vai até ele); o botão de subir vai para a pasta de cima; tocar numa pasta entra nela. Abrir
 * escolhe o caminho do campo: a pasta à mostra, ou o que a pessoa digitou. O que foi digitado fica no
 * campo até uma pasta ser lida: um caminho que não se lê não some, para a pessoa corrigir. Cancelar
 * e Abrir ficam presos no pé da janela: numa pasta com muitas pastas, não rolam para longe.
 */
export function PickerComponent({ title, machine, onChoose, onCancel }: PickerProps): ReactElement {
  const text = useText();
  const wording = useWording();
  const browse = useBrowse();
  const [typed, setTyped] = useState<string | undefined>();
  // Só uma pasta lida de novo devolve o campo a ela: depois de um erro, o digitado continua lá.
  const [shown, setShown] = useState(browse.browsed);
  if (browse.browsed !== shown) {
    setShown(browse.browsed);
    setTyped(undefined);
  }
  const path = (typed ?? browse.browsed?.path ?? '').trim();
  const visit = (next: string): void => browse.go(next);
  return (
    <Window
      footer={
        <Stack direction="row" gap="small">
          <Spacer />
          <Button onPress={onCancel} variant="quiet">
            {wording.cancel}
          </Button>
          <Button disabled={path === ''} onPress={() => onChoose(path)} variant="primary">
            {wording.picker.open}
          </Button>
        </Stack>
      }
      header={
        <>
          <Icon name="newProject" size="small" tone="faint" />
          <Text inline>{title}</Text>
          <Spacer />
          <IconButton icon="close" label={text.close} onPress={onCancel} shape="tiny" />
        </>
      }
    >
      <Stack align="stretch" gap="small">
        <Text size="small" tone="muted">
          {wording.picker.hint(machine)}
        </Text>
        <Path browsed={browse.browsed} onType={setTyped} onVisit={visit} typed={typed} />
        <Listing browse={browse} onVisit={visit} />
      </Stack>
    </Window>
  );
}
