import { useEffect, useRef, useState, type ReactElement } from 'react';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Strip } from '../../../design-system/primitives/strip.primitive';
import { Tab } from '../../../design-system/primitives/tab.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Terminal } from '../../../../../shared/schemas/terminal.schema';
import { useSessions, type Sessions } from '../hooks/use-sessions.hook';
import { useWording } from '../hooks/use-wording.hook';
import { FrameComponent } from './frame.component';
import { OutputComponent } from './output.component';
import { ShellComponent } from './shell.component';

/** A aba da saída da aplicação (as outras são as sessões, pelo id). */
const OUTPUT = 'output';

/** O que está à mostra em cima e, dividida a seção, embaixo. */
interface Shown {
  readonly top: string;
  readonly bottom: string | undefined;
  readonly select: (tab: string) => void;
  readonly add: () => void;
  readonly split: () => void;
  readonly close: (id: string) => void;
}

/** Se a aba ainda existe: a da saída, ou a de um terminal aberto. */
function exists(list: readonly Terminal[] | undefined, id: string | undefined): boolean {
  return id === OUTPUT || (list?.some((terminal) => terminal.id === id) ?? false);
}

/**
 * A aba de cima: a escolhida, se existe; senão a saída de quem está no ar, ou o último terminal
 * (parado e sem nenhum, nada até o primeiro abrir).
 */
function topOf(
  list: readonly Terminal[] | undefined,
  chosen: string | undefined,
  running: boolean,
): string {
  if (chosen !== undefined && exists(list, chosen)) return chosen;
  return running ? OUTPUT : (list?.at(-1)?.id ?? '');
}

/**
 * As abas à mostra: a escolhida (sem escolha, a saída de quem está no ar, ou o último terminal) e a
 * de baixo. Sem aplicação no ar e sem terminal nenhum, abre o primeiro.
 */
function useShown(sessions: Sessions, running: boolean): Shown {
  const [chosen, setChosen] = useState(running ? OUTPUT : undefined);
  const [lower, setLower] = useState<string>();
  const opened = useRef(false);
  const { list } = sessions;
  const top = topOf(list, chosen, running);
  const empty = list?.length === 0;
  useEffect(() => {
    if (running || !empty || opened.current) return;
    opened.current = true;
    void sessions.open().then((terminal) => terminal && setChosen(terminal.id));
  });
  const opening = async (into: (id: string) => void): Promise<void> => {
    const terminal = await sessions.open();
    if (terminal) into(terminal.id);
  };
  return {
    top,
    bottom: exists(list, lower) && lower !== top ? lower : undefined,
    select: (tab) => {
      if (tab === lower) setLower(undefined);
      setChosen(tab);
    },
    add: () => void opening(setChosen),
    split: () => {
      if (lower !== undefined) return setLower(undefined);
      setChosen(top);
      void opening(setLower);
    },
    // Fechar o que está em cima leva à saída da aplicação (a de baixo, fechada, desfaz a divisão).
    close: (id) => {
      if (id === top) setChosen(OUTPUT);
      void sessions.close(id);
    },
  };
}

function Tabs({
  terminals,
  shown,
}: {
  readonly terminals: readonly Terminal[];
  readonly shown: Shown;
}): ReactElement {
  const wording = useWording();
  return (
    <Strip variant="tabs">
      <Tab
        active={shown.top === OUTPUT}
        icon="logs"
        label={wording.output}
        onPress={() => shown.select(OUTPUT)}
      />
      {terminals.map((terminal) => (
        <Tab
          active={shown.top === terminal.id}
          closeLabel={wording.closeShell(terminal.number)}
          icon="terminal"
          key={terminal.id}
          label={wording.shell(terminal.number)}
          onClose={() => shown.close(terminal.id)}
          onPress={() => shown.select(terminal.id)}
        />
      ))}
      <IconButton icon="add" label={wording.newShell} onPress={shown.add} shape="tiny" />
    </Strip>
  );
}

/** A tela de uma aba. */
function Pane({
  tab,
  sandbox,
  terminals,
  onDone,
}: {
  readonly tab: string;
  readonly sandbox: string;
  readonly terminals: readonly Terminal[];
  readonly onDone: (id: string) => void;
}): ReactElement {
  const wording = useWording();
  if (tab === OUTPUT) return <OutputComponent source={{ sandbox }} />;
  const number = terminals.find((terminal) => terminal.id === tab)?.number ?? 0;
  return (
    <ShellComponent id={tab} key={tab} label={wording.shell(number)} onDone={() => onDone(tab)} />
  );
}

/**
 * A seção do terminal de um sandbox, ao lado do conteúdo: as abas (a saída da aplicação e os
 * terminais), abrir outro, dividir em duas telas, maximizar e recolher (as sessões continuam
 * abertas). A divisa à esquerda muda a largura. Quem está no ar abre já na saída.
 */
export function SectionComponent({
  sandbox,
  name,
  running,
  onHide,
}: {
  readonly sandbox: string;
  readonly name: string;
  readonly running: boolean;
  readonly onHide: () => void;
}): ReactElement {
  const wording = useWording();
  const sessions = useSessions(sandbox);
  const shown = useShown(sessions, running);
  const terminals = sessions.list ?? [];
  const pane = (tab: string): ReactElement => (
    <Pane onDone={shown.close} sandbox={sandbox} tab={tab} terminals={terminals} />
  );
  return (
    <FrameComponent
      actions={
        <IconButton
          active={shown.bottom !== undefined}
          icon="split"
          label={shown.bottom === undefined ? wording.split : wording.unsplit}
          onPress={shown.split}
          shape="tiny"
        />
      }
      label={wording.title(name)}
      onHide={onHide}
      tabs={<Tabs shown={shown} terminals={terminals} />}
    >
      {sessions.failed !== undefined && <Text tone="danger">{sessions.failed}</Text>}
      {shown.top !== '' && pane(shown.top)}
      {shown.bottom !== undefined && pane(shown.bottom)}
    </FrameComponent>
  );
}
