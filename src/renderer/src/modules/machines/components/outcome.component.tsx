import type { ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Link as Anchor } from '../../../design-system/primitives/link.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { HostKey, RemoteProbe } from '../../../../../shared/schemas/remote.schema';
import type { Link } from '../hooks/use-link.hook';
import { useWording } from '../hooks/use-wording.hook';
import { CommandComponent } from './command.component';

interface Tested {
  readonly link: Link;
  readonly probe: RemoteProbe;
}

/** A chave que a máquina apresenta dá para conferir e confiar por aqui: há uma, e ela não mudou. */
function trustable(probe: RemoteProbe): boolean {
  return probe.outcome === 'untrusted' && !probe.changed && probe.keys.length > 0;
}

/**
 * O arquivo da chave de host daquele tipo, no lugar de sempre de uma máquina com `sshd`; de um tipo
 * que não se sabe onde fica, nenhum.
 */
function fileOf(type: string): string | undefined {
  if (type === 'ssh-ed25519') return '/etc/ssh/ssh_host_ed25519_key.pub';
  if (type === 'ssh-rsa') return '/etc/ssh/ssh_host_rsa_key.pub';
  return type.startsWith('ecdsa-sha2-') ? '/etc/ssh/ssh_host_ecdsa_key.pub' : undefined;
}

/** A chave que a máquina apresenta: o tipo e a impressão digital, em letra de código. */
function Key({ hostKey }: { readonly hostKey: HostKey }): ReactElement {
  return (
    <Stack direction="row" gap="small">
      <Text inline size="small" tone="faint">
        {hostKey.type}
      </Text>
      <Text inline mono size="small" whole>
        {hostKey.fingerprint}
      </Text>
    </Stack>
  );
}

/**
 * A chave da máquina ainda não é conhecida. Se ela mudou desde a última vez, um aviso forte (com
 * onde a antiga pode estar guardada) e nada a aceitar por aqui; sem dar para lê-la daqui, o pedido de
 * conectar uma vez pelo terminal; senão, a impressão digital dela e o comando que mostra, na máquina,
 * a da chave daquele mesmo tipo, para comparar antes de confiar.
 */
function Untrusted({ link, probe }: Tested): ReactElement {
  const wording = useWording();
  const [hostKey] = probe.keys;
  if (probe.changed)
    return (
      <>
        <Text tone="danger">{wording.keyChanged}</Text>
        {hostKey !== undefined && <Key hostKey={hostKey} />}
      </>
    );
  if (hostKey === undefined)
    return (
      <>
        <Text size="small" tone="muted">
          {wording.keysUnread}
        </Text>
        <CommandComponent text={wording.connectOnce(link.address)} />
      </>
    );
  const file = fileOf(hostKey.type);
  return (
    <>
      <Text size="small" tone="muted">
        {wording.keyHint}
      </Text>
      <CommandComponent
        text={file === undefined ? wording.keysCommandAny : wording.keysCommand(file)}
      />
      <Key hostKey={hostKey} />
      {link.refused && (
        <Text size="small" tone="danger">
          {wording.trustRefused}
        </Text>
      )}
    </>
  );
}

/** O servidor está instalado e parado: o comando que o sobe e, discreto, que com o app lá basta abri-lo. */
function Stopped(): ReactElement {
  const wording = useWording();
  return (
    <>
      <CommandComponent text={wording.startServer} />
      <Text size="small" tone="faint">
        {wording.startByApp}
      </Text>
    </>
  );
}

/** O que cada resultado pede além da frase: as chaves a conferir, ou o comando a rodar. */
function Remedy({ link, probe }: Tested): ReactElement | null {
  const wording = useWording();
  if (probe.outcome === 'untrusted') return <Untrusted link={link} probe={probe} />;
  if (probe.outcome === 'unauthorized')
    return <CommandComponent text={wording.copyKey(link.address)} />;
  if (probe.outcome === 'stopped') return <Stopped />;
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
  // Uma chave que mudou não é "ainda não conhecida": o título diz o que houve, e o aviso vem embaixo.
  if (probe.outcome === 'untrusted' && probe.changed) return <Text>{wording.keyChangedTitle}</Text>;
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

/**
 * Por que a última chamada não deu. Confiar na chave fala pelo código do erro, com o texto dos
 * catálogos e o que o processo principal disse discreto embaixo; o resto, o que ele disse.
 */
function Failure({ link }: Pick<Tested, 'link'>): ReactElement | null {
  const wording = useWording();
  if (link.error === undefined) return null;
  const known: Readonly<Record<string, string>> = wording.trustErrors;
  const said = link.trustFailure === undefined ? undefined : known[link.trustFailure];
  if (said === undefined)
    return (
      <Text size="small" tone="danger">
        {link.error}
      </Text>
    );
  return (
    <>
      <Text size="small" tone="danger">
        {said}
      </Text>
      <Text mono size="small" tone="faint">
        {link.error}
      </Text>
    </>
  );
}

/**
 * O próximo passo do resultado: pronto, adicionar (conferindo uma máquina já ligada, reconectar);
 * com uma chave que dá para conferir, confiar; senão, testar de novo.
 */
function Next({ link, probe, busy }: Tested & { readonly busy: boolean }): ReactElement {
  const wording = useWording();
  if (probe.outcome === 'ready')
    return link.checking === undefined ? (
      <Button disabled={busy} onPress={link.add} variant="primary">
        {wording.add}
      </Button>
    ) : (
      <Button disabled={busy} onPress={link.reconnect} variant="primary">
        {wording.reconnect}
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
 * botão de adicionar; chave desconhecida, a impressão digital a conferir e o de confiar (nunca com
 * uma chave que mudou); sem acesso, sem servidor ou com ele parado, o comando a rodar, num bloco que
 * dá para copiar; fora do ar ou em outra versão, o que conferir. Em todos, o que o `ssh` disse
 * aparece discreto, e dá para testar de novo. Adicionando, dá para voltar ao endereço; conferindo a
 * chave de uma máquina já ligada, o endereço é o dela, e o fim é reconectar.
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
      <Failure link={link} />
      <Stack direction="row" gap="small">
        {link.checking === undefined && (
          <Button onPress={link.back} variant="quiet">
            {wording.editAddress}
          </Button>
        )}
        <Spacer />
        <Next busy={busy} link={link} probe={probe} />
      </Stack>
    </Stack>
  );
}
