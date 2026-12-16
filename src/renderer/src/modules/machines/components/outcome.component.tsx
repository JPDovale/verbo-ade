import type { ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Link as Anchor } from '../../../design-system/primitives/link.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { RemoteProbe } from '../../../../../shared/schemas/remote.schema';
import type { Link } from '../hooks/use-link.hook';
import { useWording } from '../hooks/use-wording.hook';
import { CommandComponent } from './command.component';

interface Tested {
  readonly link: Link;
  readonly probe: RemoteProbe;
}

/** As chaves que a máquina apresenta dão para conferir e confiar por aqui: há alguma, e nenhuma mudou. */
function trustable(probe: RemoteProbe): boolean {
  return probe.outcome === 'untrusted' && !probe.changed && probe.keys.length > 0;
}

/** As chaves que a máquina apresenta: o tipo e a impressão digital de cada uma, em letra de código. */
function Keys({ probe }: Pick<Tested, 'probe'>): ReactElement {
  return (
    <Stack align="stretch" gap="tiny">
      {probe.keys.map((key) => (
        <Stack direction="row" gap="small" key={key.fingerprint}>
          <Text inline size="small" tone="faint">
            {key.type}
          </Text>
          <Text inline mono size="small" whole>
            {key.fingerprint}
          </Text>
        </Stack>
      ))}
    </Stack>
  );
}

/**
 * A chave da máquina ainda não é conhecida. Se ela mudou desde a última vez, um aviso forte e nada a
 * aceitar por aqui; sem dar para lê-la daqui, o pedido de conectar uma vez pelo terminal; senão, as
 * impressões digitais e como conferi-las com as de lá, antes de confiar.
 */
function Untrusted({ link, probe }: Tested): ReactElement {
  const wording = useWording();
  if (probe.changed)
    return (
      <>
        <Text tone="danger">{wording.keyChanged}</Text>
        <Keys probe={probe} />
      </>
    );
  if (probe.keys.length === 0)
    return (
      <>
        <Text size="small" tone="muted">
          {wording.keysUnread}
        </Text>
        <CommandComponent text={wording.connectOnce(link.address)} />
      </>
    );
  return (
    <>
      <Text size="small" tone="muted">
        {wording.keysHint}
      </Text>
      <CommandComponent text={wording.keysCommand} />
      <Keys probe={probe} />
      {link.refused && (
        <Text size="small" tone="danger">
          {wording.trustRefused}
        </Text>
      )}
    </>
  );
}

/** O que cada resultado pede além da frase: as chaves a conferir, ou o comando a rodar. */
function Remedy({ link, probe }: Tested): ReactElement | null {
  const wording = useWording();
  if (probe.outcome === 'untrusted') return <Untrusted link={link} probe={probe} />;
  if (probe.outcome === 'unauthorized')
    return <CommandComponent text={wording.copyKey(link.address)} />;
  if (probe.outcome === 'stopped') return <CommandComponent text={wording.startServer} />;
  if (probe.outcome !== 'missing') return null;
  return (
    <>
      <Anchor href={wording.releasesPage}>{wording.releases}</Anchor>
      <CommandComponent text={wording.install} />
    </>
  );
}

/** O que o teste achou, em destaque: o servidor que respondeu, ou o que falta e o que fazer. */
function Verdict({ probe }: Pick<Tested, 'probe'>): ReactElement {
  const wording = useWording();
  if (probe.outcome === 'ready')
    return (
      <Stack direction="row" gap="small">
        <Icon name="ok" size="small" tone="positive" />
        <Text>
          {probe.server === null
            ? wording.readyUnknown
            : wording.ready(probe.server.name, probe.server.version)}
        </Text>
      </Stack>
    );
  const { title, hint } = wording.outcomes[probe.outcome];
  return (
    <Stack align="stretch" gap="tiny">
      <Text>{title}</Text>
      <Text size="small" tone="muted">
        {hint}
      </Text>
    </Stack>
  );
}

/** O próximo passo do resultado: adicionar (pronto), confiar (chaves conferíveis) ou testar de novo. */
function Next({ link, probe, busy }: Tested & { readonly busy: boolean }): ReactElement {
  const wording = useWording();
  if (probe.outcome === 'ready')
    return (
      <Button disabled={busy} onPress={link.add} variant="primary">
        {wording.add}
      </Button>
    );
  if (!trustable(probe))
    return (
      <Button onPress={link.test} variant="primary">
        {wording.testAgain}
      </Button>
    );
  return (
    <>
      <Button onPress={link.test}>{wording.testAgain}</Button>
      <Button disabled={busy} onPress={link.trust} variant="primary">
        {wording.trust}
      </Button>
    </>
  );
}

/**
 * O resultado do teste de um endereço e o próximo passo, por desfecho: pronto, quem respondeu e o
 * botão de adicionar; chave desconhecida, as impressões digitais a conferir e o de confiar (nunca
 * com uma chave que mudou); sem acesso, sem servidor ou com ele parado, o comando a rodar, num bloco
 * que dá para copiar; fora do ar ou em outra versão, o que conferir. Em todos, o que o `ssh` disse
 * aparece discreto, e dá para voltar ao endereço ou testar de novo.
 */
export function OutcomeComponent({
  link,
  probe,
  busy,
}: Tested & { readonly busy: boolean }): ReactElement {
  const wording = useWording();
  return (
    <Stack align="stretch" gap="small">
      <Verdict probe={probe} />
      <Remedy link={link} probe={probe} />
      {probe.detail !== '' && (
        <Text mono size="small" tone="faint">
          {probe.detail}
        </Text>
      )}
      {link.error !== undefined && (
        <Text size="small" tone="danger">
          {link.error}
        </Text>
      )}
      <Stack direction="row" gap="small">
        <Button onPress={link.back} variant="quiet">
          {wording.editAddress}
        </Button>
        <Spacer />
        <Next busy={busy} link={link} probe={probe} />
      </Stack>
    </Stack>
  );
}
