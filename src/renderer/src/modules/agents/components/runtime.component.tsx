import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Disclosure } from '../../../design-system/primitives/disclosure.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent, Runtime } from '../../../../../shared/schemas/agent.schema';
import { seatOf } from '../../../../../shared/kernel/seat';
import type { Provider } from '../../../../../shared/schemas/connection.schema';
import { ModelComponent } from './model.component';
import { PermissionsComponent } from './permissions.component';
import { useDraft } from '../hooks/use-draft.hook';
import { useText } from '../../language/hooks/use-text.hook';
import { useConnections } from '../../settings/hooks/use-connections.hook';
import type { Mine } from '../../projects/hooks/use-mine.hook';
import { useWording } from '../../projects/hooks/use-wording.hook';

/** Um runtime numa linha: a marca do provedor, o modelo e o esforço. */
function Line({
  title,
  runtime,
}: {
  readonly title: string;
  readonly runtime: Runtime;
}): ReactElement {
  const text = useText();
  const effort = runtime.provider === 'codex' ? runtime.reasoningEffort : runtime.effort;
  return (
    <Stack direction="row" gap="small">
      <Text inline size="small" tone="muted">
        {title}
      </Text>
      <Brand name={runtime.provider} size="small" />
      <Text inline size="small" tone="faint">
        {`${runtime.model} · ${text.efforts[effort]}`}
      </Text>
    </Stack>
  );
}

/** O editor de outro runtime: o modelo, o esforço, as permissões e o botão de usá-lo. */
function Chooser({
  providers,
  onConnect,
  onUse,
}: {
  readonly providers: readonly Provider[];
  readonly onConnect: () => void;
  readonly onUse: (runtime: Runtime) => void;
}): ReactElement {
  const wording = useWording();
  const editor = useDraft([], undefined, providers);
  const { runtime } = editor;
  return (
    <Stack align="stretch" gap="small">
      <ModelComponent editor={editor} onConnect={onConnect} />
      {runtime && <PermissionsComponent editor={editor} />}
      <Stack direction="row">
        <Button disabled={!runtime} onPress={() => runtime && onUse(runtime)} variant="primary">
          {wording.useThis}
        </Button>
      </Stack>
    </Stack>
  );
}

/** O que a pessoa pode fazer: trocar o runtime (o editor, aberto) e, se trocou, voltar ao padrão. */
function Choices({
  person,
  own,
  providers,
  onConnect,
  onChoose,
}: {
  readonly person: string;
  readonly own: boolean;
  readonly providers: readonly Provider[];
  readonly onConnect: () => void;
  readonly onChoose: (runtime: Runtime | null) => Promise<boolean>;
}): ReactElement {
  const wording = useWording();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Text size="small" tone="faint">
        {wording.whoYouAre(person)}
      </Text>
      <Disclosure
        label={wording.change}
        onToggle={() => setOpen(!open)}
        open={open}
        summary={wording.change}
      >
        <Chooser
          onConnect={onConnect}
          onUse={(runtime) => void onChoose(runtime).then((done) => setOpen(!done))}
          providers={providers}
        />
      </Disclosure>
      {own && (
        <Stack direction="row">
          <Button onPress={() => void onChoose(null)} variant="secondary">
            {wording.backToDefault}
          </Button>
        </Stack>
      )}
    </>
  );
}

/**
 * Os avisos: sem conta do provedor com que o agente roda, pendente (mais de uma conta do provedor e
 * nenhuma escolhida) ou sem quem a pessoa é no git.
 */
function Notes({
  missing,
  pending,
  person,
}: {
  /** O provedor sem conta conectada (nenhum, quando há conta). */
  readonly missing: Provider | undefined;
  /** O provedor em que a pessoa tem mais de uma conta e não escolheu (nenhum, quando não falta). */
  readonly pending: Provider | undefined;
  readonly person: string | null | undefined;
}): ReactElement {
  const wording = useWording();
  return (
    <>
      {missing && (
        <Text size="small" tone="danger">
          {wording.noAccountFor(missing)}
        </Text>
      )}
      {pending && (
        <Text size="small" tone="danger">
          {`${wording.pendingHint(pending)} ${wording.pendingWhere}`}
        </Text>
      )}
      {person === null && (
        <Text size="small" tone="faint">
          {wording.noPersonHint}
        </Text>
      )}
    </>
  );
}

/** Os provedores com conta conectada (nenhum enquanto a lista não chega). */
function connectedOf(state: ReturnType<typeof useConnections>['state']): readonly Provider[] {
  return state.status === 'ready' ? state.connections.map((entry) => entry.provider) : [];
}

/**
 * O que a seção mostra: o runtime que a pessoa escolheu, quem ela é, o provedor sem conta e o
 * provedor em que a conta está pendente.
 */
interface View {
  readonly own: Runtime | undefined;
  readonly person: string | null | undefined;
  /** Só depois que as contas chegam: antes, nada falta. */
  readonly missing: Provider | undefined;
  readonly pending: Provider | undefined;
}

/** A conta do agente no provedor: o que falta (nenhuma conta) ou o que espera (mais de uma). */
function lackOf(
  provider: Provider,
  chosen: string | undefined,
  connections: ReturnType<typeof useConnections>['state'],
): Pick<View, 'missing' | 'pending'> {
  if (connections.status !== 'ready') return { missing: undefined, pending: undefined };
  const { status } = seatOf(provider, connections.connections, chosen);
  return {
    missing: status === 'missing' ? provider : undefined,
    pending: status === 'pending' ? provider : undefined,
  };
}

function viewOf(
  agent: Agent,
  mine: Mine['state'],
  connections: ReturnType<typeof useConnections>['state'],
): View {
  if (mine.status !== 'ready')
    return {
      own: undefined,
      person: undefined,
      ...lackOf(agent.runtime.provider, undefined, connections),
    };
  const own = mine.runtimes[agent.slug];
  const { provider } = own ?? agent.runtime;
  return { own, person: mine.person, ...lackOf(provider, mine.accounts[agent.slug], connections) };
}

/**
 * Como um agente do projeto roda para a pessoa: o padrão do `agent.md`, o dela (em
 * `.verbo/people/<pessoa>.yaml`, quando ela trocou) e, aberto, o editor para trocar ou voltar ao
 * padrão. Sem conta conectada do provedor com que ele roda, ou com a conta pendente, um aviso diz o
 * que fazer.
 */
export function RuntimeComponent({
  agent,
  mine,
  onConnect,
}: {
  readonly agent: Agent;
  /** O arquivo da pessoa no projeto do agente. */
  readonly mine: Mine;
  readonly onConnect: () => void;
}): ReactElement {
  const wording = useWording();
  const connections = useConnections().state;
  const [error, setError] = useState<string | undefined>();
  const { own, person, missing, pending } = viewOf(agent, mine.state, connections);
  const choose = async (next: Runtime | null): Promise<boolean> => {
    const failed = await mine.choose(agent.slug, next);
    setError(failed?.message);
    return failed === undefined;
  };
  return (
    <Field title={wording.howYouRun}>
      <Stack align="stretch" gap="small">
        <Line runtime={agent.runtime} title={wording.projectDefault} />
        {own && <Line runtime={own} title={wording.yours} />}
        <Notes missing={missing} pending={pending} person={person} />
        {person && (
          <Choices
            onChoose={choose}
            onConnect={onConnect}
            own={own !== undefined}
            person={person}
            providers={connectedOf(connections)}
          />
        )}
        {error !== undefined && (
          <Text size="small" tone="danger">
            {error}
          </Text>
        )}
      </Stack>
    </Field>
  );
}
