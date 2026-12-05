import { useState, type ReactElement } from 'react';
import { Markdown } from '../../../design-system/primitives/markdown.primitive';
import { Panel } from '../../../design-system/primitives/panel.primitive';
import { Strip } from '../../../design-system/primitives/strip.primitive';
import { Tab } from '../../../design-system/primitives/tab.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { SpecVersion } from '../../../../../shared/schemas/spec.schema';
import { useSpec, type SpecState } from '../../chats/hooks/use-spec.hook';
import { useWording } from '../../chats/hooks/use-wording.hook';
import { FrameComponent } from '../../terminal/components/frame.component';
import { useFormats } from '../../language/hooks/use-formats.hook';

/** Quem gravou a versão e o que mudou nela, depois da versão e da hora. */
function detailsOf(entry: SpecVersion): string {
  return [entry.agent, entry.note].filter((part) => part !== undefined).join(' · ');
}

/** O texto da versão aberta: a versão com quem a gravou e o que mudou, o caminho e a spec. */
function Sheet({ read }: { readonly read: SpecState }): ReactElement {
  const wording = useWording();
  const formats = useFormats();
  if (read.status === 'failed')
    return (
      <Panel canvas>
        <Text size="small" tone="danger">
          {wording.specFailed(read.message)}
        </Text>
      </Panel>
    );
  if (read.status !== 'ready') return <Panel canvas>{null}</Panel>;
  const { spec } = read;
  const entry = spec.versions.find((one) => one.version === spec.version);
  const details = entry === undefined ? '' : detailsOf(entry);
  return (
    <Panel canvas>
      {entry !== undefined && (
        <Text size="small" tone="muted">
          {wording.specVersion(entry.version, formats.date(Date.parse(entry.at)))}
          {details === '' ? '' : ` · ${details}`}
        </Text>
      )}
      <Text size="small" tone="faint">
        {spec.path}
      </Text>
      <Markdown>{spec.text}</Markdown>
    </Panel>
  );
}

/**
 * A spec da execução do chat numa seção ao lado do conteúdo, como a saída dos testes: uma aba por
 * versão (a atual aberta, e as anteriores para ver o que mudou de uma para outra), a versão com quem
 * a gravou e o que mudou, o caminho em que os agentes a leem e o texto.
 */
export function SpecComponent({
  chat,
  onHide,
}: {
  readonly chat: string;
  readonly onHide: () => void;
}): ReactElement {
  const wording = useWording();
  const [chosen, setChosen] = useState<number>();
  const read = useSpec(chat, chosen);
  const spec = read.status === 'ready' ? read.spec : undefined;
  const versions = spec?.versions ?? [];
  const last = versions.at(-1)?.version;
  return (
    <FrameComponent
      label={spec === undefined ? wording.spec : wording.specTitle(spec.version)}
      onHide={onHide}
      tabs={
        <Strip variant="tabs">
          {versions.map((one) => (
            <Tab
              active={one.version === spec?.version}
              icon="logs"
              key={one.version}
              label={wording.specVersionTab(one.version)}
              onPress={() => setChosen(one.version === last ? undefined : one.version)}
            />
          ))}
        </Strip>
      }
    >
      <Sheet read={read} />
    </FrameComponent>
  );
}
