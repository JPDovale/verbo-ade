import { useState, type ReactElement } from 'react';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { IconTile } from '../../../design-system/primitives/icon-tile.primitive';
import { ItemCard } from '../../../design-system/primitives/item-card.primitive';
import { Markdown } from '../../../design-system/primitives/markdown.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Release } from '../../../../../shared/kernel/changelog';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { useChangelog } from '../hooks/use-changelog.hook';
import { useWording } from '../hooks/use-wording.hook';

/** A marca da versão que está rodando, à direita do cartão dela. */
function Installed(): ReactElement {
  const wording = useWording();
  return (
    <Stack align="center" direction="row" gap="tiny">
      <Icon name="ok" size="tiny" tone="positive" />
      <Text inline size="small" tone="positive">
        {wording.changelog.installed}
      </Text>
    </Stack>
  );
}

interface ReleaseCardProps {
  readonly release: Release;
  /** É a versão que está rodando. */
  readonly installed: boolean;
  readonly open: boolean;
  readonly onToggle: () => void;
}

/** Uma versão num cartão: o número, o dia em que saiu e, aberto, o que mudou nela. */
function ReleaseCard({ release, installed, open, onToggle }: ReleaseCardProps): ReactElement {
  const wording = useWording();
  const formats = useFormats();
  const { version, date, notes } = release;
  return (
    <ItemCard
      detail={date === null ? undefined : formats.calendar(Date.parse(`${date}T12:00:00`))}
      label={wording.changelog.open(version)}
      leading={<IconTile accent={installed} name="changelog" />}
      onToggle={onToggle}
      open={open}
      title={version}
      trailing={installed ? <Installed /> : undefined}
    >
      {open && notes !== '' && <Markdown>{notes}</Markdown>}
      {open && notes === '' && (
        <Text size="small" tone="faint">
          {wording.changelog.empty}
        </Text>
      )}
    </ItemCard>
  );
}

/**
 * A página Novidades: cada versão do app num cartão, a mais nova em cima e já aberta. A que está
 * rodando leva a marca de instalada.
 */
export function ChangelogComponent(): ReactElement {
  const { releases, current } = useChangelog();
  const [opened, setOpened] = useState(releases[0]?.version);
  return (
    <Stack align="stretch" gap="small">
      {releases.map((release) => (
        <ReleaseCard
          installed={release.version === current}
          key={release.version}
          onToggle={() => setOpened(opened === release.version ? undefined : release.version)}
          open={opened === release.version}
          release={release}
        />
      ))}
    </Stack>
  );
}
