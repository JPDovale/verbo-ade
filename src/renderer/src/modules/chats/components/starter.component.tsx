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
import type { RuntimeEditor } from '../../agents/hooks/use-runtime.hook';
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
  readonly runtime: RuntimeEditor;
  /** As contas do provedor do modelo escolhido. */
  readonly connections: readonly Connection[];
  /** A conta escolhida para o chat novo. */
  readonly selected: string | undefined;
  readonly onChoose: (id: string) => void;
}

/** A conta em que o chat roda, entre as do provedor do modelo; sem nenhuma, diz onde conectar. */
function AccountRow({ connections, selected, onChoose }: Omit<StarterProps, 'runtime'>) {
  const wording = useWording();
  const chosen = connections.find((connection) => connection.id === selected);
  if (connections.length === 0)
    return (
      <SettingRow description={wording.noProviderAccount} title={wording.account}>
        <Text inline tone="faint">
          {wording.chooseAccount}
        </Text>
      </SettingRow>
    );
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
 * O começo de um chat novo, na própria janela, com os mesmos seletores da criação de um agente: o
 * modelo (com a barra dos provedores) e o esforço, a conta do provedor desse modelo e as permissões
 * na forma dele. O chat só nasce com a primeira mensagem.
 */
export function StarterComponent({ runtime, ...account }: StarterProps): ReactElement {
  const wording = useWording();
  return (
    <>
      <SectionHeader title={wording.starterTitle}>{wording.starterHint}</SectionHeader>
      <Card>
        <ModelComponent editor={runtime} />
        <AccountRow {...account} />
      </Card>
      <PermissionsComponent editor={runtime} />
    </>
  );
}
