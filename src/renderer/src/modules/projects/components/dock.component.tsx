import { useState, type ReactElement, type ReactNode } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Aside } from '../../../design-system/primitives/aside.primitive';
import { HoverCard } from '../../../design-system/primitives/hover-card.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { ChatPull } from '../../../../../shared/schemas/pull.schema';
import { useSpec, type SpecState } from '../../chats/hooks/use-spec.hook';
import { useWording as useChatWording } from '../../chats/hooks/use-wording.hook';
import { useDock, type Dock, type DockSource } from '../hooks/use-dock.hook';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { useUsage } from '../hooks/use-usage.hook';
import { useWording } from '../hooks/use-wording.hook';
import { ReportComponent } from '../../terminal/components/report.component';
import { SectionComponent as TerminalComponent } from '../../terminal/components/section.component';
import { ContextComponent, type AgentContext } from './context.component';
import { DockedComponent } from './docked.component';
import { PullComponent } from './pull.component';
import { RunComponent } from './run.component';
import { SpecComponent } from './spec.component';
import { StatusComponent } from './status.component';
import { VerdictComponent } from './verdict.component';

/**
 * Recolhida, o que dá para ver e usar sem abrir: a spec (abre ao lado), as worktrees (passar o mouse
 * as lista, com o botão de iniciar cada uma), um ponto por sandbox e um por execução de teste, e o PR
 * (passar o mouse mostra o cartão dele; pressionar o abre no navegador).
 */
function Marks({
  dock,
  pull,
  spec,
  onSpec,
  onOpen,
}: {
  readonly dock: Dock;
  readonly pull: ChatPull | null;
  readonly spec: SpecState;
  readonly onSpec: () => void;
  /** Abre a seção (onde cada worktree tem o botão de iniciar). */
  readonly onOpen: () => void;
}): ReactElement {
  const wording = useWording();
  const chatWording = useChatWording();
  return (
    <>
      {spec.status === 'ready' && spec.spec.versions.length > 0 && (
        <IconButton icon="spec" label={chatWording.showSpec} onPress={onSpec} shape="tiny" />
      )}
      {dock.worktrees.length > 0 && (
        <HoverCard content={<Worktrees dock={dock} />}>
          <IconButton icon="worktree" label={wording.worktrees} onPress={onOpen} shape="tiny" />
        </HoverCard>
      )}
      {dock.sandboxes.length > 0 && <Icon name="terminal" size="tiny" tone="faint" />}
      {dock.sandboxes.map((sandbox) => (
        <StatusComponent health={sandbox.health} key={sandbox.id} status={sandbox.status} />
      ))}
      {dock.runs.length > 0 && <Icon name="lab" size="tiny" tone="faint" />}
      {dock.runs.map((run) => (
        <VerdictComponent
          key={run.id}
          label={`${wording.runState(run)} · ${wording.suiteCount(run.suites.length)}`}
          status={run.status}
        />
      ))}
      <PullComponent compact pull={pull} />
    </>
  );
}

function Sandboxes({
  dock,
  onTerminal,
}: {
  readonly dock: Dock;
  readonly onTerminal: (sandbox: string) => void;
}): ReactElement | null {
  const wording = useWording();
  const usage = useUsage(dock.sandboxes[0]?.project);
  if (dock.sandboxes.length === 0) return null;
  return (
    <Field title={wording.sandboxes}>
      {dock.sandboxes.map((sandbox) => (
        <DockedComponent
          key={sandbox.id}
          usage={usage.get(sandbox.id)}
          onStart={() => dock.start(sandbox.id)}
          onStop={() => dock.stop(sandbox.id)}
          onTerminal={() => onTerminal(sandbox.id)}
          onVisit={dock.visit}
          sandbox={sandbox}
        />
      ))}
    </Field>
  );
}

/** A spec da execução: a versão atual, quando foi gravada, e abri-la ao lado. */
function Spec({
  spec,
  onShow,
}: {
  readonly spec: SpecState;
  readonly onShow: () => void;
}): ReactElement | null {
  const wording = useChatWording();
  const formats = useFormats();
  const last = spec.status === 'ready' ? spec.spec.versions.at(-1) : undefined;
  if (last === undefined) return null;
  return (
    <Field title={wording.spec}>
      <Stack align="center" direction="row" gap="small">
        <Text inline size="small">
          {wording.specVersion(last.version, formats.date(Date.parse(last.at)))}
        </Text>
        <IconButton
          icon="reveal"
          label={wording.showSpec}
          onPress={onShow}
          shape="tiny"
          tone="raised"
        />
      </Stack>
    </Field>
  );
}

/** As worktrees da conversa sem sandbox: a branch de cada uma e iniciar a aplicação nela. */
function Worktrees({ dock }: { readonly dock: Dock }): ReactElement | null {
  const wording = useWording();
  if (dock.worktrees.length === 0) return null;
  return (
    <Field title={wording.worktrees}>
      {dock.worktrees.map((worktree) => {
        const branch = worktree.branch ?? wording.detached(worktree.from);
        return (
          <Stack align="center" direction="row" gap="small" key={worktree.id}>
            <Text inline size="small">
              {branch}
            </Text>
            <IconButton
              icon="test"
              label={wording.startSandbox(branch)}
              onPress={() => dock.start(worktree.id)}
              shape="tiny"
              tone="raised"
            />
          </Stack>
        );
      })}
    </Field>
  );
}

/** Os testes: as execuções, ou o aviso de que não há, ou por que não deu para lê-las. */
/** O rosto e o nome de um chat (quem os sabe é a conversa, que tem os agentes dela). */
type Face = (chat: string) => ReactNode;
type Name = (chat: string) => string | undefined;

function Runs({
  dock,
  onOutput,
  face,
  nameOf,
}: {
  readonly dock: Dock;
  readonly onOutput: (run: string, suite?: string) => void;
  readonly face: Face | undefined;
  readonly nameOf: Name | undefined;
}): ReactElement {
  const wording = useWording();
  return (
    <Field title={wording.tests}>
      {dock.failed !== undefined && (
        <Text size="small" tone="danger">
          {wording.testsFailed(dock.failed)}
        </Text>
      )}
      {dock.failed === undefined && dock.runs.length === 0 && (
        <Text size="small" tone="faint">
          {wording.noRuns}
        </Text>
      )}
      {dock.runs.map((run) => (
        <RunComponent
          asker={run.requester === null ? undefined : nameOf?.(run.requester)}
          avatar={run.requester === null ? undefined : face?.(run.requester)}
          key={run.id}
          narrow
          onCancel={() => dock.cancel(run.id)}
          onOutput={(suite) => onOutput(run.id, suite)}
          run={run}
        />
      ))}
    </Field>
  );
}

/** O que está aberto ao lado: o terminal de um sandbox, a saída de uma execução ou a spec. */
type Side =
  | { readonly sandbox: string }
  | { readonly run: string; readonly suite?: string }
  | { readonly spec: string };

/** A seção aberta ao lado desta, se alguma (e o que ela mostra ainda existe). */
function Beside({
  side,
  dock,
  onHide,
}: {
  readonly side: Side | undefined;
  readonly dock: Dock;
  readonly onHide: () => void;
}): ReactElement | null {
  if (!side) return null;
  if ('spec' in side) return <SpecComponent chat={side.spec} key={side.spec} onHide={onHide} />;
  if ('run' in side) {
    const run = dock.runs.find((one) => one.id === side.run);
    if (!run) return null;
    return (
      <ReportComponent
        key={`${run.id} ${side.suite ?? ''}`}
        onHide={onHide}
        run={run.id}
        suite={side.suite}
        suites={run.suites}
      />
    );
  }
  const shell = dock.sandboxes.find((sandbox) => sandbox.id === side.sandbox);
  if (!shell) return null;
  return (
    <TerminalComponent
      key={shell.id}
      name={shell.branch ?? shell.name}
      onHide={onHide}
      running={shell.status !== 'stopped' && shell.status !== 'failed'}
      sandbox={shell.id}
    />
  );
}

/**
 * A seção lateral da janela de um chat: a janela de contexto de cada agente, as worktrees da conversa
 * (onde se inicia um sandbox), os sandboxes em que ela está rodando, os testes dela e o PR da branch
 * do chat. Aparece sozinha
 * quando há um deles, e pode ser recolhida. Uma porta
 * pressionada abre no navegador do app (`onBrowse` mostra a janela dele). O terminal de um sandbox
 * abre numa seção à esquerda desta, que o conteúdo divide com ela, e a saída de uma execução de
 * testes também.
 */
export function DockComponent({
  renderFace,
  nameOf,
  pull = null,
  contexts = [],
  ...source
}: DockSource & {
  readonly renderFace?: Face | undefined;
  readonly nameOf?: Name | undefined;
  /** O PR da branch do chat, lido agora (nenhum: sem PR). */
  readonly pull?: ChatPull | null | undefined;
  readonly contexts?: readonly AgentContext[];
}): ReactElement | null {
  const wording = useWording();
  const dock = useDock(source);
  const [side, setSide] = useState<Side>();
  const spec = useSpec(source.chat);
  const environment =
    dock.sandboxes.length + dock.worktrees.length + dock.runs.length > 0 ||
    dock.failed !== undefined;
  const papers = pull !== null || spec.status === 'ready';
  const showSpec = (): void =>
    setSide((current) => (current && 'spec' in current ? undefined : { spec: source.chat }));
  if (!environment && !papers && contexts.length === 0) return null;
  return (
    <>
      <Beside dock={dock} onHide={() => setSide(undefined)} side={side} />
      <Aside
        label={wording.dock}
        renderMarks={(open) => (
          <Marks dock={dock} onOpen={open} onSpec={showSpec} pull={pull} spec={spec} />
        )}
        onToggle={dock.toggle}
        open={dock.open}
        hideLabel={wording.hideDock}
        showLabel={wording.showDock}
      >
        <ContextComponent contexts={contexts} face={renderFace} nameOf={nameOf} />
        <Spec onShow={showSpec} spec={spec} />
        <Worktrees dock={dock} />
        <Sandboxes
          dock={dock}
          onTerminal={(id) =>
            setSide((current) =>
              current && 'sandbox' in current && current.sandbox === id
                ? undefined
                : { sandbox: id },
            )
          }
        />
        {environment && (
          <Runs
            dock={dock}
            face={renderFace}
            nameOf={nameOf}
            onOutput={(run, suite) => setSide(suite === undefined ? { run } : { run, suite })}
          />
        )}
        <PullComponent pull={pull} />
      </Aside>
    </>
  );
}
