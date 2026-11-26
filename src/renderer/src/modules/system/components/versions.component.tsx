import type { ReactElement } from 'react';
import { List } from '../../../design-system/primitives/list.primitive';
import { ListItem } from '../../../design-system/primitives/list-item.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useVersions } from '../hooks/use-versions.hook';

/** As versões do Electron, do Chromium e do Node, ou por que não vieram. */
export function VersionsComponent(): ReactElement {
  const state = useVersions();
  if (state.status === 'loading') return <Text tone="muted">Carregando versões…</Text>;
  if (state.status === 'failed') return <Text tone="muted">{state.error.message}</Text>;
  return (
    <List>
      <ListItem>Electron v{state.versions.electron}</ListItem>
      <ListItem>Chromium v{state.versions.chrome}</ListItem>
      <ListItem>Node v{state.versions.node}</ListItem>
    </List>
  );
}
