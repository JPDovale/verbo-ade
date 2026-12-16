import { execFile, spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Duplex, PassThrough } from 'node:stream';
import { WebSocket, type RawData } from 'ws';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { tolerate } from '../../../../../shared/kernel/tolerant';
import {
  remoteAddressSchema,
  remoteHostSchema,
  remotePortSchema,
  type HostKey,
  type RemoteAddress,
  type RemoteProbe,
} from '../../../../../shared/schemas/remote.schema';
import {
  PROTOCOL,
  serverFrameSchema,
  type ServerFrame,
} from '../../../../../shared/schemas/wire.schema';
import { TunnelProvider, type Trust, type TunnelDiagnosis } from '../tunnel.provider';

/** Um programa do sistema: o executável e os argumentos que vêm antes dos nossos. */
type Program = readonly [string, ...string[]];

/** Onde ficam as chaves que o app guarda e como rodar o `ssh` desta máquina. */
export interface Ssh {
  /**
   * O `known_hosts` só do app, na pasta privada: as chaves que a pessoa conferiu pela interface. O
   * `ssh` o lê junto com o `~/.ssh/known_hosts` dela. No Windows, com `/` no lugar de `\`.
   */
  readonly knownHosts: string;
  /** O `ssh` do sistema (sem isto, o do `PATH`). */
  readonly ssh?: Program;
  /** O `ssh-keyscan` do sistema (sem isto, o do `PATH`). */
  readonly keyscan?: Program;
  /** O prazo do teste de um endereço, do `ssh` às boas-vindas do servidor (20 s). */
  readonly probeMs?: number;
  /** O prazo de cada comando curto (`ssh -G`, `ssh-keyscan`). */
  readonly commandMs?: number;
}

/**
 * O comando que roda na outra máquina, sempre este: o `pipe` do servidor do Verbo instalado lá, que
 * liga o stdio ao socket local dele. Nunca é montado com texto da pessoa.
 */
const REMOTE_COMMAND =
  'exec "$HOME/.local/share/verbo-ade-server/current/bin/verbo-ade-server" pipe';

/**
 * Os códigos com que o `pipe` sai quando o servidor de lá não atende: não o achou rodando (69,
 * `EX_UNAVAILABLE`) ou o socket que achou não é do usuário (77, `EX_NOPERM`).
 */
const SERVER_STOPPED = [69, 77];
/** Os códigos com que o shell de lá sai quando o comando não existe ou não pode rodar. */
const NOT_RUNNABLE = [126, 127];
/** O código do próprio `ssh` quando ele falha: os outros são do comando que rodou lá. */
const SSH_FAILED = 255;
/** O maior quadro lido no teste de um endereço: as boas-vindas são pequenas. */
const PROBE_PAYLOAD = 1024 * 1024;
/** O tanto do que o `ssh` escreveu no erro que fica guardado (o fim: a última linha diz o motivo). */
const STDERR_LIMIT = 8 * 1024;
/** Quanto esperar, depois de o `ssh` sair, pelo resto do que ele escreveu no erro. */
const STDERR_GRACE_MS = 250;
const PROBE_MS = 20_000;
const COMMAND_MS = 15_000;
/** A maior espera entre duas tentativas de um fio que volta sozinho. */
const MAX_WAIT_MS = 30_000;
/** O tipo de uma chave (`ssh-ed25519`, `ecdsa-sha2-nistp256`, `sk-ssh-ed25519@openssh.com`). */
const KEY_TYPE = /^[a-z0-9][a-z0-9@.-]{0,63}$/;
const KEY_BLOB = /^[A-Za-z0-9+/]+={0,2}$/;
/**
 * Os tipos de chave de host que servem, do mais forte ao mais fraco, na ordem em que o OpenSSH os
 * prefere por padrão. Um tipo fora daqui (DSA, que saiu do OpenSSH) nunca é mostrado nem guardado.
 */
const KEY_STRENGTH = [
  'ssh-ed25519',
  'ecdsa-sha2-nistp256',
  'ecdsa-sha2-nistp384',
  'ecdsa-sha2-nistp521',
  'ssh-rsa',
];

/** As falhas que não se resolvem sozinhas: tentar de novo em laço só incomoda a outra máquina. */
const STUCK: ReadonlySet<TunnelDiagnosis['state']> = new Set([
  'untrusted',
  'unauthorized',
  'missing',
]);

/**
 * As opções de todo `ssh` daqui: sem terminal, sem agente nem X11 repassados, sem caractere de
 * escape, nunca pedindo senha (`BatchMode`), só com chave de host conhecida e sem repasse de porta.
 * O `%` do caminho é dobrado (o `ssh` o lê como um símbolo) e as aspas guardam os espaços dele.
 */
function fixedOptions(knownHosts: string): string[] {
  return [
    '-T',
    '-a',
    '-x',
    '-e',
    'none',
    '-o',
    'BatchMode=yes',
    '-o',
    'StrictHostKeyChecking=yes',
    '-o',
    'ConnectTimeout=10',
    '-o',
    'ServerAliveInterval=15',
    '-o',
    'ServerAliveCountMax=3',
    '-o',
    'ClearAllForwardings=yes',
    '-o',
    'LogLevel=ERROR',
    '-o',
    `UserKnownHostsFile="${knownHosts.replaceAll('%', '%%')}" ~/.ssh/known_hosts`,
  ];
}

/**
 * O caminho do `known_hosts` do app vai entre aspas no valor de uma opção do `ssh`, que não tem como
 * escapar uma aspa nem uma quebra de linha: um caminho com elas não serve, e nenhum `ssh` roda.
 */
const BAD_PATH = /["\r\n]/;

const BAD_PATH_MESSAGE =
  'A pasta de dados do app tem aspas ou uma quebra de linha no caminho: o ssh não consegue ler o known_hosts de lá. Mova a pasta de dados para um caminho sem esses caracteres.';

/** A porta e o usuário, quando a pessoa os disse (sem eles, valem os do `~/.ssh/config`). */
function reach(address: RemoteAddress): string[] {
  return [
    ...(address.port === null ? [] : ['-p', String(address.port)]),
    ...(address.user === null ? [] : ['-l', address.user]),
  ];
}

/** Como um fio acabou. */
interface Ending {
  /** O código de saída do `ssh` (`null` quando um sinal o parou, ou quando ele nem rodou). */
  readonly code: number | null;
  /** O fim do que ele escreveu no erro. */
  readonly stderr: string;
  /**
   * Fomos nós que o cortamos, e por quê: quem falava pelo fio o fechou (`closed`), ou todos os
   * `ssh` foram parados porque o app está fechando (`stopped`). `null`: ele saiu por conta própria.
   */
  readonly cut: 'closed' | 'stopped' | null;
  /** O `ssh` nem rodou: o que o sistema disse. */
  readonly failure: string | null;
}

/** Um fio aberto: o stdio do `ssh` e como ele acaba. */
interface Wire {
  readonly stream: Duplex;
  readonly ended: Promise<Ending>;
}

/** A última linha com texto do que o `ssh` escreveu. */
function lastLine(text: string): string {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
  return (lines.at(-1) ?? '').slice(0, 300);
}

/** O que o fim de um `ssh` quer dizer: o estado e se a chave de host mudou. */
interface Verdict {
  readonly state: TunnelDiagnosis['state'];
  readonly changed: boolean;
}

/**
 * As falhas do próprio `ssh` (que só valem com o código dele, 255), na ordem em que acontecem: a
 * chave de host antes da autenticação. O texto vem do OpenSSH com `LogLevel=ERROR`.
 */
const SSH_FAILURES: readonly (Verdict & { readonly said: RegExp })[] = [
  { state: 'untrusted', changed: true, said: /REMOTE HOST IDENTIFICATION HAS CHANGED/ },
  { state: 'untrusted', changed: false, said: /Host key verification failed/ },
  {
    state: 'unauthorized',
    changed: false,
    said: /Permission denied \(|Too many authentication failures/,
  },
];

/**
 * O estado pelo código de saída, antes de qualquer texto: o erro que chega junto traz também o que a
 * conta de lá escreve (um `.bashrc` que diz "command not found", um servidor que imita a frase do
 * `ssh`), e isso não pode decidir nada. Só o código 255, que é do próprio `ssh`, deixa o texto dele
 * dizer se foi a chave de host ou a autenticação.
 */
function verdictOf(code: number | null, stderr: string): Verdict {
  if (code !== null && SERVER_STOPPED.includes(code)) return { state: 'stopped', changed: false };
  if (code !== null && NOT_RUNNABLE.includes(code)) return { state: 'missing', changed: false };
  const failure =
    code === SSH_FAILED ? SSH_FAILURES.find((item) => item.said.test(stderr)) : undefined;
  return { state: failure?.state ?? 'offline', changed: failure?.changed ?? false };
}

/** O que dizer de um `ssh` que saiu sem escrever nada no erro. */
function silent(code: number | null): string {
  return code === null
    ? 'O ssh foi interrompido, sem dizer o motivo.'
    : `O ssh saiu com o código ${String(code)}, sem dizer o motivo.`;
}

/**
 * O que o fim de um `ssh` quer dizer, num dos estados de uma máquina: o servidor do Verbo está
 * instalado lá e parado, não está instalado, a chave de host não é conhecida (ou mudou), nenhuma
 * chave desta máquina foi aceita, ou o resto (não resolveu o nome, recusou, estourou o prazo): fora
 * do ar. O detalhe é a última linha do que foi escrito no erro.
 */
function diagnose(ending: Ending): TunnelDiagnosis {
  if (ending.failure !== null)
    return {
      state: 'offline',
      detail: `O ssh não rodou nesta máquina: ${ending.failure}`,
      changed: false,
    };
  const said = lastLine(ending.stderr);
  return {
    ...verdictOf(ending.code, ending.stderr),
    detail: said === '' ? silent(ending.code) : said,
  };
}

function parse(raw: RawData): ServerFrame | undefined {
  try {
    const parsed = tolerate(serverFrameSchema, JSON.parse(raw.toString()));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/** O endereço como chave do diagnóstico. */
function keyOf(address: RemoteAddress): string {
  return JSON.stringify([address.host, address.user, address.port]);
}

/** Só o que o `ssh` usa do endereço, conferido de novo pelos schemas (`undefined` quando não vale). */
function checked(address: RemoteAddress): RemoteAddress | undefined {
  const parsed = remoteAddressSchema.safeParse({
    host: address.host,
    user: address.user,
    port: address.port,
  });
  return parsed.success ? parsed.data : undefined;
}

function invalid(): Result<never, AppError> {
  return fail({ code: 'invalid-address', message: 'O endereço da máquina não vale para o ssh.' });
}

/** Um fio que já nasce morto: o `ssh` nem foi chamado, e `settle` fica sabendo por quê. */
function dead(message: string, settle: (ending: Ending) => void): Wire {
  const stream = new PassThrough();
  const ending = { code: null, stderr: '', cut: null, failure: message };
  stream.on('error', () => {});
  settle(ending);
  stream.destroy(new Error(message));
  return { stream, ended: Promise.resolve(ending) };
}

/** Uma chave lida da máquina: o tipo, a chave e a impressão digital dela. */
interface Scanned extends HostKey {
  readonly blob: string;
}

/**
 * As chaves de uma saída do `ssh-keyscan` (`nome tipo chave`, uma por linha; o que começa com `#` é
 * comentário). A impressão digital é a que o `ssh` mostra: `SHA256:` e o SHA-256 da chave em base64,
 * sem o `=` do fim (conferido com o `ssh-keygen -lf`). Uma linha fora desse formato fica de fora.
 */
function scannedKeys(output: string): Scanned[] {
  const keys = output.split('\n').flatMap((line): Scanned[] => {
    const [, type, blob, ...rest] = line.trim().split(/\s+/);
    if (line.startsWith('#') || type === undefined || blob === undefined || rest.length > 0)
      return [];
    if (!KEY_TYPE.test(type) || !KEY_BLOB.test(blob)) return [];
    const digest = createHash('sha256').update(Buffer.from(blob, 'base64')).digest('base64');
    return [{ type, blob, fingerprint: `SHA256:${digest.replace(/=+$/, '')}` }];
  });
  return keys.filter(
    (key, index) => keys.findIndex((other) => other.fingerprint === key.fingerprint) === index,
  );
}

/** Onde a máquina está de verdade, como o `ssh` resolve o endereço (`ssh -G`). */
interface Resolved {
  readonly hostname: string;
  readonly port: number;
  /** O nome sob o qual o `ssh` procura a chave dela no `known_hosts`. */
  readonly name: string;
  /** Os tipos de chave de host, na ordem em que o `ssh` os prefere para esta máquina. */
  readonly order: readonly string[];
  /** Há um salto no caminho (`ProxyJump`, `ProxyCommand`): daqui não dá para ler as chaves dela. */
  readonly proxied: boolean;
}

/** O valor de uma opção na saída do `ssh -G` (`opção valor`, uma por linha). */
function optionOf(output: string, option: string): string | undefined {
  const line = output.split('\n').find((item) => item.startsWith(`${option} `));
  return line?.slice(option.length + 1).trim();
}

/**
 * O nome sob o qual o OpenSSH procura a chave de uma máquina no `known_hosts`. Conferido com o
 * OpenSSH 9.6, com `StrictHostKeyChecking=yes`: ele procura o nome de verdade (o `HostName` do
 * `~/.ssh/config`, que o `ssh -G` devolve em `hostname`), nunca o apelido dado na linha de comando;
 * fora da porta 22, como `[nome]:porta`. Com `HostKeyAlias`, procura só esse nome, sem a porta. Por
 * isso cada chave é guardada com um nome só: o que ele consulta.
 */
function knownName(hostname: string, port: number, alias: string | undefined): string {
  if (alias !== undefined) return alias;
  return port === 22 ? hostname : `[${hostname}]:${String(port)}`;
}

/** As assinaturas novas de RSA: outro nome de algoritmo, a mesma chave `ssh-rsa`. */
const RSA_SIGNATURES: ReadonlySet<string> = new Set(['rsa-sha2-512', 'rsa-sha2-256']);

/**
 * O tipo de chave de um algoritmo de chave de host. Só o nome exato conta: os de certificado
 * (`…-cert-v01@openssh.com`, que o `ssh` lista antes dos outros) não são chaves de `known_hosts`.
 */
function keyTypeOf(algorithm: string): string {
  return RSA_SIGNATURES.has(algorithm) ? 'ssh-rsa' : algorithm;
}

/**
 * Os tipos de chave na ordem em que o `ssh` os negocia com uma máquina que ele ainda não conhece: a
 * do `hostkeyalgorithms` do `ssh -G` (por padrão ed25519, depois ecdsa, depois rsa; outra, só quando
 * o `~/.ssh/config` da pessoa fixa a lista), e no fim o que ele não citou, do mais forte ao mais
 * fraco.
 */
function preference(output: string): string[] {
  const listed = (optionOf(output, 'hostkeyalgorithms') ?? '').split(',').map(keyTypeOf);
  return [...listed, ...KEY_STRENGTH].filter((type) => KEY_STRENGTH.includes(type));
}

/**
 * A chave que conta, entre as que a máquina apresenta: uma só, a primeira na ordem do `ssh`.
 *
 * O `ssh-keyscan` não prova que a máquina TEM as chaves que imprime (ele larga a troca de chaves
 * antes da assinatura): quem responde naquela porta pode imprimir a chave pública verdadeira de um
 * tipo e a própria de outro. Por isso a pessoa confere, e o app guarda, uma chave só. Com ela no
 * `known_hosts`, o OpenSSH põe o tipo conhecido na frente da proposta e negocia esse (conferido com
 * o 9.6: só a ecdsa guardada, ele negocia ecdsa); se a outra ponta só oferece outro tipo, a conexão
 * falha fechada. Nada de `HostKeyAlgorithms` na linha de comando: uma lista fixa desliga essa
 * reordenação e acusaria "a chave mudou" para quem já tem a máquina no `~/.ssh/known_hosts` com
 * outro tipo.
 */
function strongest(keys: readonly Scanned[], order: readonly string[]): Scanned | undefined {
  return order.flatMap((type) => keys.filter((key) => key.type === type))[0];
}

/** Uma opção de salto que vale (o `ssh -G` só a escreve quando existe; `none` a desliga). */
function proxies(value: string | undefined): boolean {
  return value !== undefined && value !== 'none';
}

/** O endereço resolvido, com cada valor conferido pelos mesmos padrões dos schemas antes do uso. */
function resolved(output: string): Resolved | undefined {
  const hostname = remoteHostSchema.safeParse(optionOf(output, 'hostname'));
  const port = remotePortSchema.safeParse(Number(optionOf(output, 'port')));
  const alias = optionOf(output, 'hostkeyalias');
  const named = alias === undefined ? undefined : remoteHostSchema.safeParse(alias);
  if (!hostname.success || !port.success || named?.success === false) return undefined;
  return {
    hostname: hostname.data,
    port: port.data,
    name: knownName(hostname.data, port.data, named?.data),
    order: preference(output),
    proxied: proxies(optionOf(output, 'proxyjump')) || proxies(optionOf(output, 'proxycommand')),
  };
}

/** O que um comando curto escreveu, ou por que ele não rodou. */
interface Ran {
  readonly stdout: string;
  readonly failure: string | null;
}

/** O teste de um endereço, antes de ler as chaves dela. */
type Attempt = Omit<RemoteProbe, 'keys'>;

function attemptOf(diagnosis: TunnelDiagnosis): Attempt {
  return {
    outcome: diagnosis.state,
    detail: diagnosis.detail,
    changed: diagnosis.changed,
    server: null,
  };
}

/** O que veio pelo fio no teste: se a conversa do protocolo chegou a abrir, e o primeiro quadro. */
interface Greeting {
  /** O servidor de lá aceitou abrir a conversa (antes disso, o que veio não era dele). */
  readonly opened: boolean;
  /** O primeiro quadro (`null`: o fio fechou antes, ou o que veio não é um quadro do protocolo). */
  readonly frame: ServerFrame | null;
}

/** Um teste que acabou sem resposta do servidor de lá. */
function unanswered(detail: string): Attempt {
  return { outcome: 'offline', detail, changed: false, server: null };
}

/** O que dizer de um fio que respondeu, mas não como o servidor do Verbo. */
function garbled(greeting: Greeting): Attempt {
  // Sem a conversa aberta, o que chegou veio antes do servidor: a conta de lá escreve na saída ao
  // entrar (um `echo` no `.bashrc`), e isso embaralha o protocolo. Não é caso de trocar de versão.
  return greeting.opened
    ? {
        outcome: 'incompatible',
        detail: 'A máquina respondeu algo que esta versão do Verbo não entende.',
        changed: false,
        server: null,
      }
    : unanswered(
        'O que chegou pelo ssh não é a resposta do servidor do Verbo: a conta de lá escreve algo na saída ao entrar (confira o .bashrc e o .profile dela), e a conexão precisa da saída limpa.',
      );
}

/** O que o servidor de lá respondeu ao `hello`. */
function answered(frame: ServerFrame | null): Attempt | undefined {
  if (frame?.type === 'welcome')
    return { outcome: 'ready', detail: '', changed: false, server: frame.server };
  if (frame?.type !== 'refused') return undefined;
  return {
    outcome: frame.error.code === 'protocol-mismatch' ? 'incompatible' : 'offline',
    detail: frame.error.message,
    changed: false,
    server: null,
  };
}

/**
 * O túnel pelo `ssh` do sistema, rodado sem shell (o programa e os argumentos), com `--` antes do
 * destino e as opções fixas: o comando de lá é uma constante, e o endereço só entra depois de
 * conferido pelos schemas. As chaves de host que a pessoa confere ficam num `known_hosts` só do app.
 */
export class SshAdapter extends TunnelProvider {
  /** O diagnóstico da última tentativa de cada endereço. */
  private readonly last = new Map<string, TunnelDiagnosis | null>();
  /** Como parar cada `ssh` rodando agora (os fios abertos e os testes em curso). */
  private readonly running = new Set<(why: 'stopped') => void>();
  /** As gravações do `known_hosts`, uma atrás da outra. */
  private saving: Promise<unknown> = Promise.resolve();

  constructor(private readonly config: Ssh) {
    super();
  }

  /**
   * Abre o fio até a máquina, para a conexão falar o protocolo do servidor por ele. Quando o `ssh`
   * sai, o motivo fica guardado como o diagnóstico do endereço antes de o fio fechar: quem decide a
   * próxima tentativa (`backoff`) já o encontra.
   */
  dial(address: RemoteAddress): Duplex {
    const key = keyOf(address);
    return this.wire(address, (ending) => this.last.set(key, ending.cut ? null : diagnose(ending)))
      .stream;
  }

  override diagnosis(address: RemoteAddress): Result<TunnelDiagnosis | null, AppError> {
    return ok(this.last.get(keyOf(address)) ?? null);
  }

  override forget(address: RemoteAddress): Result<boolean, AppError> {
    return ok(this.last.delete(keyOf(address)));
  }

  override stop(): Result<number, AppError> {
    const running = [...this.running];
    running.forEach((halt) => halt('stopped'));
    return ok(running.length);
  }

  override backoff(address: RemoteAddress, attempts: number): Result<number | null, AppError> {
    const last = this.last.get(keyOf(address));
    if (last && STUCK.has(last.state)) return ok(null);
    return ok(Math.min(MAX_WAIT_MS, 1_000 * 2 ** Math.min(Math.max(attempts, 1) - 1, 5)));
  }

  override async probe(address: RemoteAddress): Promise<Result<RemoteProbe, AppError>> {
    const target = checked(address);
    if (!target) return invalid();
    if (this.unusable()) return fail({ code: 'invalid-path', message: BAD_PATH_MESSAGE });
    const tried = await this.attempt(target);
    if (tried.outcome !== 'untrusted') return ok({ ...tried, keys: [] });
    const read = await this.key(target);
    if (!read.ok)
      return ok({ ...tried, detail: `${tried.detail} ${read.error.message}`, keys: [] });
    const { type, fingerprint } = read.value.key;
    return ok({ ...tried, keys: [{ type, fingerprint }] });
  }

  override async trust(
    address: RemoteAddress,
    fingerprints: readonly string[],
  ): Promise<Result<Trust, AppError>> {
    const target = checked(address);
    if (!target) return invalid();
    if (this.unusable()) return fail({ code: 'trust-failed', message: BAD_PATH_MESSAGE });
    // Antes de guardar, o próprio `ssh` diz como a chave dela está: uma que mudou nunca é aceita
    // por aqui (guardar a nova ao lado da antiga faria o `ssh` aceitá-la), e uma que ele já
    // conhece não precisa de nada.
    const tried = await this.attempt(target);
    if (tried.outcome === 'offline') return fail({ code: 'unreachable', message: tried.detail });
    if (tried.outcome !== 'untrusted') return ok({ trusted: true });
    if (tried.changed)
      return fail({
        code: 'host-key-changed',
        message:
          'A chave desta máquina mudou desde a última vez. Confira com quem cuida dela e troque a chave guardada pelo terminal: a interface não aceita uma chave que mudou.',
      });
    const read = await this.key(target);
    if (!read.ok) return read;
    // Só a chave que o teste mostraria vale: a impressão digital conferida de outra (de outro tipo,
    // que a máquina também imprime) não confirma esta, e nada é guardado.
    const { name, key } = read.value;
    if (!fingerprints.includes(key.fingerprint)) return ok({ trusted: false });
    // A linha é montada aqui, do nome que o `ssh` consulta e do que o keyscan leu agora: nunca de um
    // texto que a pessoa (ou a interface) mandou.
    const saved = await this.save([`${name} ${key.type} ${key.blob}`]);
    return saved.ok ? ok({ trusted: true }) : saved;
  }

  /** O caminho do `known_hosts` do app não cabe numa opção do `ssh`. */
  private unusable(): boolean {
    return BAD_PATH.test(this.config.knownHosts);
  }

  private program(which: 'ssh' | 'keyscan'): Program {
    return this.config[which] ?? [which === 'ssh' ? 'ssh' : 'ssh-keyscan'];
  }

  /**
   * O `ssh` até a máquina, com o stdio como um stream só. Quem fala por ele só percebe o fim quando
   * o stream é destruído, e isso acontece depois de o `ssh` sair e de `settle` saber como ele
   * acabou: a entrada e a saída do processo passam por dois repasses que não fecham sozinhos, senão
   * o fim da saída chegaria antes do motivo (e quem decide a próxima tentativa decidiria sem ele).
   * Fechado daqui, o `ssh` é parado.
   */
  private wire(address: RemoteAddress, settle: (ending: Ending) => void): Wire {
    const target = checked(address);
    if (this.unusable()) return dead(BAD_PATH_MESSAGE, settle);
    if (!target) return dead('O endereço da máquina não vale para o ssh.', settle);
    const [program, ...first] = this.program('ssh');
    const args = [...fixedOptions(this.config.knownHosts), ...reach(target), '--', target.host];
    const child = spawn(program, [...first, ...args, REMOTE_COMMAND], { windowsHide: true });
    const input = new PassThrough();
    const output = new PassThrough();
    input.pipe(child.stdin);
    child.stdout.pipe(output, { end: false });
    const stream = Duplex.from({ writable: input, readable: output });
    const state: { stderr: string; cut: Ending['cut']; settled: boolean } = {
      stderr: '',
      cut: null,
      settled: false,
    };
    child.stderr.on('data', (chunk: Buffer) => {
      state.stderr = `${state.stderr}${chunk.toString()}`.slice(-STDERR_LIMIT);
    });
    child.stdin.on('error', () => {});
    stream.on('error', () => {});
    // O stream só fecha sozinho depois do `ssh` (em `finish`): antes disso, foi quem falava por ele
    // que o fechou (ou o app está fechando), e o `ssh` não tem mais para quem falar.
    const halt = (why: 'closed' | 'stopped'): void => {
      if (state.settled) return;
      state.cut ??= why;
      child.kill();
    };
    this.running.add(halt);
    stream.once('close', () => halt('closed'));
    const ended = new Promise<Ending>((resolve) => {
      const finish = (code: number | null, failure: string | null): void => {
        if (state.settled) return;
        state.settled = true;
        this.running.delete(halt);
        const ending = { code, stderr: state.stderr, cut: state.cut, failure };
        settle(ending);
        resolve(ending);
        stream.destroy();
      };
      child.once('error', (error) => finish(null, error.message));
      child.once('exit', (code) => {
        // O erro pode chegar um instante depois da saída: espera o fim dele, mas não para sempre
        // (um processo que o `ssh` deixou para trás pode segurá-lo aberto).
        if (child.stderr.readableEnded) return finish(code, null);
        child.stderr.once('end', () => finish(code, null));
        setTimeout(() => finish(code, null), STDERR_GRACE_MS).unref();
      });
    });
    return { stream, ended };
  }

  /**
   * Diz `hello` pelo fio e devolve o que veio: se o servidor abriu a conversa, e o primeiro quadro
   * dele (`null` se o fio fechou antes, ou se o que veio não é um quadro do protocolo).
   */
  private greet(stream: Duplex): Promise<Greeting> {
    return new Promise((resolve) => {
      const socket = new WebSocket('ws://verbo.local/', {
        createConnection: () => stream,
        maxPayload: PROBE_PAYLOAD,
      });
      const heard = { opened: false };
      socket.once('open', () => {
        heard.opened = true;
        socket.send(JSON.stringify({ type: 'hello', protocol: PROTOCOL }));
      });
      socket.once('message', (raw) => {
        resolve({ opened: true, frame: parse(raw) ?? null });
        socket.terminate();
      });
      socket.on('error', () => {});
      socket.once('close', () => resolve({ opened: heard.opened, frame: null }));
    });
  }

  /** Abre um fio só para o teste (sem mexer no diagnóstico de ninguém) e vê quem responde por ele. */
  private async attempt(address: RemoteAddress): Promise<Attempt> {
    const wire = this.wire(address, () => {});
    const deadline = { expired: false };
    const timer = setTimeout(() => {
      deadline.expired = true;
      wire.stream.destroy();
    }, this.config.probeMs ?? PROBE_MS);
    const greeting = await this.greet(wire.stream);
    clearTimeout(timer);
    const reply = answered(greeting.frame);
    if (reply) return reply;
    const ending = await wire.ended;
    if (ending.cut === null) return attemptOf(diagnose(ending));
    if (ending.cut === 'stopped')
      return unanswered('O teste foi interrompido: o app está fechando.');
    return deadline.expired ? unanswered('A máquina não respondeu a tempo.') : garbled(greeting);
  }

  /** Roda um comando curto, com prazo, e devolve o que ele escreveu (mesmo saindo com erro). */
  private run(program: Program, args: readonly string[]): Promise<Ran> {
    const [command, ...first] = program;
    return new Promise((resolve) => {
      execFile(
        command,
        [...first, ...args],
        { timeout: this.config.commandMs ?? COMMAND_MS, windowsHide: true },
        (error, stdout) => resolve({ stdout, failure: error ? lastLine(error.message) : null }),
      );
    });
  }

  /**
   * A chave da máquina que conta (uma só: veja `strongest`) e o nome sob o qual o `ssh` a procura.
   */
  private async key(
    address: RemoteAddress,
  ): Promise<Result<{ readonly name: string; readonly key: Scanned }, AppError>> {
    const options = [...fixedOptions(this.config.knownHosts), ...reach(address)];
    const asked = await this.run(this.program('ssh'), [...options, '-G', '--', address.host]);
    const place = resolved(asked.stdout);
    if (!place)
      return fail({
        code: 'unresolved',
        message: `Não deu para saber onde o ssh acha esta máquina${asked.failure === null ? '.' : `: ${asked.failure}`}`,
      });
    if (place.proxied)
      return fail({
        code: 'unreadable-keys',
        message:
          'A máquina fica atrás de um salto do ssh: daqui não dá para ler as chaves dela. Conecte uma vez pelo terminal e confira a chave por lá.',
      });
    const scan = ['-T', '5', '-p', String(place.port), '--', place.hostname];
    const scanned = scannedKeys((await this.run(this.program('keyscan'), scan)).stdout);
    const key = strongest(scanned, place.order);
    if (!key)
      return fail({
        code: 'unreadable-keys',
        message: 'Não deu para ler daqui as chaves que a máquina apresenta.',
      });
    return ok({ name: place.name, key });
  }

  /** Põe as linhas na fila de gravação do `known_hosts` do app. */
  private save(lines: readonly string[]): Promise<Result<true, AppError>> {
    const done = this.saving.then(() => this.write(lines));
    this.saving = done;
    return done;
  }

  /**
   * Acrescenta as linhas ao `known_hosts` do app: o arquivo inteiro num temporário novo (`wx`), só
   * do dono (0600), renomeado por cima. Quem lê (o `ssh`) vê o antigo ou o novo, nunca a metade.
   */
  private async write(lines: readonly string[]): Promise<Result<true, AppError>> {
    const file = this.config.knownHosts;
    const temporary = `${file}.${randomUUID()}.tmp`;
    try {
      const kept = (await this.stored(file)).split('\n').filter((line) => line.trim() !== '');
      const text = `${[...new Set([...kept, ...lines])].join('\n')}\n`;
      await mkdir(dirname(file), { recursive: true });
      await writeFile(temporary, text, { flag: 'wx', mode: 0o600, flush: true });
      await rename(temporary, file);
      return ok(true);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return fail({ code: 'trust-failed', message });
    } finally {
      // O temporário que sobrou de uma gravação que falhou sai; se nem isso dá, a falha de antes é
      // a que conta.
      await rm(temporary, { force: true }).catch(() => false);
    }
  }

  /**
   * O `known_hosts` do app como está (vazio enquanto não existe). Um arquivo que existe e não se lê
   * falha a gravação inteira: gravar por cima perderia as chaves já guardadas.
   */
  private stored(file: string): Promise<string> {
    return readFile(file, 'utf8').catch((error: unknown) =>
      error instanceof Error && 'code' in error && error.code === 'ENOENT'
        ? ''
        : Promise.reject(error),
    );
  }
}
