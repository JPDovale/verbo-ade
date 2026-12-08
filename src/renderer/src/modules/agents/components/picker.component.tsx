import type { ReactElement } from 'react';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Dropdown, type DropdownProps } from '../../../design-system/primitives/dropdown.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import { useText } from '../../language/hooks/use-text.hook';
import type { DraftEditor } from '../hooks/use-draft.hook';

/** As contas para escolher junto com o modelo (num chat): todas, a escolhida e como escolher. */
export interface Accounts {
  readonly all: readonly Connection[];
  readonly account: string | undefined;
  readonly chooseAccount: (id: string) => void;
}

type Models = DraftEditor['models'];
type Harnesses = DraftEditor['harnesses'];
type DropdownGroup = NonNullable<DropdownProps['groups']>[number];

/** O número da conta entre as do mesmo provedor, quando ele tem mais de uma (nenhum, com uma só). */
function badgeOf(connection: Connection, all: readonly Connection[]): string | undefined {
  const same = all.filter((item) => item.provider === connection.provider);
  return same.length > 1 ? String(same.indexOf(connection) + 1) : undefined;
}

/** O que vai no seletor de uma opção: a conta e o modelo, juntos. */
function idOf(account: string, model: string): string {
  return `${account}/${model}`;
}

/** Um grupo por harness com conta conectada, na ordem do servidor: a marca, o nome e os modelos dele. */
function providerGroups(models: Models, harnesses: Harnesses): DropdownGroup[] {
  return harnesses
    .filter((harness) => models.some((model) => model.provider === harness.id))
    .map((harness) => ({
      id: harness.id,
      label: harness.label,
      content: <Brand name={harness.id} />,
      items: models
        .filter((model) => model.provider === harness.id)
        .map((model) => ({ id: model.id, content: <Text inline>{model.name}</Text> })),
    }));
}

/** Um grupo por conta: a marca (com o número, entre várias do provedor), o nome dela e os modelos. */
function accountGroups(models: Models, harnesses: Harnesses, accounts: Accounts): DropdownGroup[] {
  const nameOf = (provider: string): string =>
    harnesses.find((harness) => harness.id === provider)?.label ?? provider;
  return accounts.all
    .filter((connection) => models.some((model) => model.provider === connection.provider))
    .map((connection) => ({
      id: connection.id,
      label: `${nameOf(connection.provider)} · ${connection.label}`,
      content: <Brand badge={badgeOf(connection, accounts.all)} name={connection.provider} />,
      items: models
        .filter((model) => model.provider === connection.provider)
        .map((model) => ({
          id: idOf(connection.id, model.id),
          content: <Text inline>{model.name}</Text>,
        })),
    }));
}

/** Escolhe o modelo e, com as contas, a conta dele (a opção diz as duas: `conta/modelo`). */
function choose(editor: DraftEditor, accounts: Accounts | undefined, id: string): void {
  if (!accounts) return editor.chooseModel(id);
  const slash = id.indexOf('/');
  editor.chooseModel(id.slice(slash + 1));
  accounts.chooseAccount(id.slice(0, slash));
}

/** O modelo escolhido, no botão: a marca (com o número da conta, entre várias) e o nome. */
function Chosen({
  model,
  badge,
  chip,
}: {
  readonly model: Models[number];
  readonly badge: string | undefined;
  readonly chip: boolean;
}): ReactElement {
  return (
    <Stack direction="row" gap={chip ? 'tiny' : 'small'}>
      <Brand badge={badge} badgeAt="beside" name={model.provider} size="small" />
      <Text inline size={chip ? 'small' : 'body'} tone={chip ? 'muted' : 'default'}>
        {model.name}
      </Text>
    </Stack>
  );
}

/**
 * O seletor de modelo: a marca dos provedores com conta conectada numa barra à esquerda e os modelos
 * do aberto à direita. Com as contas (num chat), a barra tem uma entrada por conta, e escolher um
 * modelo escolhe a conta junto. Numa linha de configuração (`field`), sozinho na largura toda de uma
 * coluna (`wide`) ou dentro da caixa de mensagem (`chip`), menor e abrindo para cima.
 */
export function PickerComponent({
  editor,
  accounts,
  variant = 'field',
}: {
  readonly editor: DraftEditor;
  readonly accounts?: Accounts | undefined;
  readonly variant?: 'field' | 'chip' | 'wide';
}): ReactElement {
  const text = useText();
  const { draft, models, harnesses } = editor;
  const chosen = models.find((model) => model.id === draft.model);
  const account = accounts?.all.find((connection) => connection.id === accounts.account);
  const chip = variant === 'chip';
  return (
    <Dropdown
      groups={
        accounts ? accountGroups(models, harnesses, accounts) : providerGroups(models, harnesses)
      }
      label={text.model}
      onChoose={(id) => choose(editor, accounts, id)}
      selected={account ? idOf(account.id, draft.model) : draft.model}
      value={
        chosen && (
          <Chosen
            badge={account && accounts && badgeOf(account, accounts.all)}
            chip={chip}
            model={chosen}
          />
        )
      }
      variant={variant}
    />
  );
}
