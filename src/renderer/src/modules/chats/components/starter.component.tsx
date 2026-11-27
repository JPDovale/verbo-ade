import type { ReactElement } from 'react';
import { SectionHeader } from '../../../design-system/patterns/section-header.pattern';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import { ModelComponent } from '../../agents/components/model.component';
import { PermissionsComponent } from '../../agents/components/permissions.component';
import type { DraftEditor } from '../../agents/hooks/use-draft.hook';
import { useWording } from '../hooks/use-wording.hook';

/** Uma conta numa linha: a marca do provedor e o rótulo. */
function AccountName({ connection }: { readonly connection: Connection }): ReactElement {
  return (
    <Stack direction="row" gap="small">
      <Brand name={connection.provider} size="small" />
      <Text inline>{connection.label}</Text>
    </Stack>
  );
}

export interface StarterProps {
  /** Como o chat vai rodar: o modelo (e com ele o provedor), o esforço e as permissões. */
  readonly editor: DraftEditor;
  /** As contas do provedor do modelo escolhido. */
  readonly connections: readonly Connection[];
  /** A conta escolhida para o chat novo. */
  readonly selected: string | undefined;
  readonly onChoose: (id: string) => void;
  /** Leva às conexões das configurações, para conectar um provedor. */
  readonly onConnect: () => void;
}

/** A conta em que o chat roda, entre as do provedor do modelo. */
function AccountRow({
  connections,
  selected,
  onChoose,
}: Pick<StarterProps, 'connections' | 'selected' | 'onChoose'>): ReactElement {
  const wording = useWording();
  const chosen = connections.find((connection) => connection.id === selected);
  return (
    <SettingRow description={wording.accountHint} title={wording.account}>
      <Dropdown
        items={connections.map((connection) => ({
          id: connection.id,
          content: <AccountName connection={connection} />,
        }))}
        label={wording.account}
        onChoose={onChoose}
        selected={selected ?? ''}
        value={
          chosen ? (
            <AccountName connection={chosen} />
          ) : (
            <Text inline tone="faint">
              {wording.chooseAccount}
            </Text>
          )
        }
      />
    </SettingRow>
  );
}

/**
 * O começo de um chat novo, na própria janela, com os seletores da criação de um agente: o modelo
 * (só os provedores com conta; sem nenhuma, o seletor leva às conexões) e o esforço, a conta do
 * provedor desse modelo e as permissões na forma dele. O chat só nasce com a primeira mensagem.
 */
export function StarterComponent({ editor, onConnect, ...account }: StarterProps): ReactElement {
  const wording = useWording();
  return (
    <>
      <SectionHeader title={wording.starterTitle}>{wording.starterHint}</SectionHeader>
      <Card>
        <ModelComponent editor={editor} onConnect={onConnect} />
        {account.connections.length > 0 && <AccountRow {...account} />}
      </Card>
      {editor.runtime && <PermissionsComponent editor={editor} />}
    </>
  );
}
