import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createServer as createEcho, type Server as Echo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Duplex } from 'node:stream';
import { afterEach, describe, expect, test } from 'vitest';
import { WebSocketServer } from 'ws';
import { SshAdapter, type Ssh } from './ssh.adapter';

/**
 * O `ssh` e o `ssh-keyscan` de mentira, rodados pelo Node: anotam os argumentos que receberam e
 * fazem o que o roteiro (`scenario.json`, ao lado) manda para a máquina pedida. Como o `ssh`: sai
 * com um código depois de escrever no erro, fica preso, ou liga o stdio a um socket (o que o `pipe`
 * do servidor faz do outro lado); com `-G`, escreve como o endereço se resolve. `banner` é o que a
 * conta de lá escreve na saída ao entrar, antes de tudo.
 */
const FAKE = `
const { appendFileSync, readFileSync } = require('node:fs');
const { connect } = require('node:net');
const { join } = require('node:path');
const [role, ...args] = process.argv.slice(2);
appendFileSync(join(__dirname, role + '.jsonl'), JSON.stringify(args) + '\\n');
const scenario = JSON.parse(readFileSync(join(__dirname, 'scenario.json'), 'utf8'));
const host = args[args.indexOf('--') + 1];
const plan = scenario[role === 'ssh' && args.includes('-G') ? 'resolved' : role][host] ?? {};
process.stdout.write(plan.banner ?? '');
if (plan.pipe) {
  const socket = connect(plan.pipe);
  process.stdin.pipe(socket);
  socket.pipe(process.stdout);
  socket.on('close', () => process.exit(0));
} else if (plan.hang) {
  setInterval(() => {}, 1000);
} else {
  process.stderr.write('x'.repeat(plan.noise ?? 0) + (plan.noise ? '\\n' : '') + (plan.stderr ?? ''));
  process.stdout.write(plan.stdout ?? '', () => process.exit(plan.code ?? 0));
}
`;

/** O que o programa de mentira faz para uma máquina. */
interface Plan {
  readonly stderr?: string;
  readonly stdout?: string;
  readonly code?: number;
  readonly noise?: number;
  readonly hang?: boolean;
  readonly pipe?: string;
  readonly banner?: string;
}

/** O roteiro: por máquina, o `ssh` até ela, o `ssh -G` dela e o `ssh-keyscan` dela. */
interface Scenario {
  readonly ssh?: Readonly<Record<string, Plan>>;
  readonly resolved?: Readonly<Record<string, Plan>>;
  readonly keyscan?: Readonly<Record<string, Plan>>;
}

interface Stage {
  readonly tunnel: SshAdapter;
  /** A pasta dos programas de mentira e do que eles anotaram. */
  readonly folder: string;
  /** O `known_hosts` do app. */
  readonly knownHosts: string;
  /** Troca o roteiro. */
  play(scenario: Scenario): void;
  /** Os argumentos de cada vez que o programa rodou. */
  ran(role: 'ssh' | 'keyscan'): unknown;
}

const roots: string[] = [];
const servers: { close(): unknown }[] = [];

function tempFolder(): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-tunnel-'));
  roots.push(root);
  return root;
}

function stage(scenario: Scenario, extra: Partial<Ssh> = {}): Stage {
  const folder = tempFolder();
  const script = join(folder, 'fake.cjs');
  const knownHosts = join(folder, 'private', 'known_hosts');
  writeFileSync(script, FAKE);
  writeFileSync(join(folder, 'ssh.jsonl'), '');
  writeFileSync(join(folder, 'keyscan.jsonl'), '');
  const play = (next: Scenario): void =>
    writeFileSync(
      join(folder, 'scenario.json'),
      JSON.stringify({ ssh: {}, resolved: {}, keyscan: {}, ...next }),
    );
  play(scenario);
  const tunnel = new SshAdapter({
    knownHosts,
    ssh: [process.execPath, script, 'ssh'],
    keyscan: [process.execPath, script, 'keyscan'],
    ...extra,
  });
  return {
    tunnel,
    folder,
    knownHosts,
    play,
    ran: (role) =>
      readFileSync(join(folder, `${role}.jsonl`), 'utf8')
        .split('\n')
        .filter((line) => line !== '')
        .map((line): unknown => JSON.parse(line)),
  };
}

/** Espera o fio fechar (o `ssh` saiu, ou foi cortado). */
function closed(stream: Duplex): Promise<string> {
  return new Promise((resolve) => {
    stream.once('close', () => resolve('closed'));
    stream.resume();
  });
}

/** Um servidor que devolve o que recebe, num socket do Unix (o outro lado do `pipe`). */
async function echo(): Promise<string> {
  const path = join(tempFolder(), 'echo.sock');
  const server: Echo = createEcho((socket) => socket.pipe(socket));
  servers.push(server);
  await new Promise<void>((resolve) => {
    server.listen(path, resolve);
  });
  return path;
}

interface Remote {
  /** O socket do servidor de mentira. */
  readonly path: string;
  /** Os quadros que ele recebeu. */
  readonly frames: unknown[];
}

/** Um servidor do Verbo de mentira, num socket do Unix: responde ao `hello` com o texto dado. */
async function remote(answer: string): Promise<Remote> {
  const path = join(tempFolder(), 'server.sock');
  const http: Server = createServer();
  const wss = new WebSocketServer({ server: http });
  servers.push({ close: () => wss.clients.forEach((client) => client.terminate()) }, wss, http);
  const frames: unknown[] = [];
  wss.on('connection', (socket) => {
    socket.on('message', (raw) => {
      frames.push(JSON.parse(raw.toString()));
      socket.send(answer);
    });
  });
  await new Promise<void>((resolve) => {
    http.listen(path, resolve);
  });
  return { path, frames };
}

afterEach(() => {
  servers.splice(0).forEach((server) => server.close());
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

const SERVER = { id: 'srv-far', name: 'forja', version: '1.0.0', build: 'b1' };
const WELCOME = JSON.stringify({
  type: 'welcome',
  protocol: 2,
  range: { min: 2, max: 2 },
  capabilities: ['events'],
  server: SERVER,
});

/** A recusa do servidor, como ele a escreve no fio. */
function refusal(code: string, message: string): string {
  return JSON.stringify({ type: 'refused', error: { code, message } });
}

const FORJA = { host: 'forja.local', user: 'ana', port: 2222 };
const PLAIN = { host: 'forja.local', user: null, port: null };

/** As opções de todo `ssh`, até o `known_hosts` (que muda com a pasta). */
const FIXED =
  '-T -a -x -e none -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=10 -o ServerAliveInterval=15 -o ServerAliveCountMax=3 -o ClearAllForwardings=yes -o LogLevel=ERROR -o'.split(
    ' ',
  );

/** Um endereço só com o nome da máquina. */
function at(host: string): { host: string; user: null; port: null } {
  return { host, user: null, port: null };
}

/** O que um teste devolve quando falta algo: o que faltou, o que foi dito e as chaves lidas. */
function probed(
  outcome: string,
  detail: string,
  keys: readonly unknown[] = [],
  changed = false,
): unknown {
  return { ok: true, value: { outcome, detail, keys, changed, server: null } };
}

/** O diagnóstico de um fio que não ficou de pé. */
function fault(state: string, detail: string, changed = false): unknown {
  return { ok: true, value: { state, detail, changed } };
}

const COMMAND = 'exec "$HOME/.local/share/verbo-ade-server/current/bin/verbo-ade-server" pipe';

/** O que o OpenSSH 9.6 escreve em cada falha (copiado de execuções de verdade). */
const UNKNOWN_KEY =
  'No ED25519 host key is known for forja.local and you have requested strict checking.\nHost key verification failed.\n';
const CHANGED_KEY = `@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@
@    WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!     @
@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@
IT IS POSSIBLE THAT SOMEONE IS DOING SOMETHING NASTY!
Someone could be eavesdropping on you right now (man-in-the-middle attack)!
It is also possible that a host key has just been changed.
The fingerprint for the ED25519 key sent by the remote host is
SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU.
Please contact your system administrator.
Add correct host key in /home/ana/.ssh/known_hosts to get rid of this message.
Offending ED25519 key in /home/ana/.ssh/known_hosts:1
  remove with:
  ssh-keygen -f '/home/ana/.ssh/known_hosts' -R 'forja.local'
Host key for forja.local has changed and you have requested strict checking.
Host key verification failed.
`;
const DENIED = 'ana@forja.local: Permission denied (publickey).\n';

/** As chaves públicas de host do github.com, e a impressão digital que o `ssh-keygen -lf` dá a cada uma. */
const ED25519 = 'AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl';
const ECDSA =
  'AAAAE2VjZHNhLXNoYTItbmlzdHAyNTYAAAAIbmlzdHAyNTYAAABBBEmKSENjQEezOmxkZMy7opKgwFB9nkt5YRrYMjNuG5N87uRgg6CLrbo5wAdT/y6v0mKV0U2w0WZ2YB/++Tpockg=';
const RSA =
  'AAAAB3NzaC1yc2EAAAADAQABAAABgQCj7ndNxQowgcQnjshcLrqPEiiphnt+VTTvDP6mHBL9j1aNUkY4Ue1gvwnGLVlOhGeYrnZaMgRK6+PKCUXaDbC7qtbW8gIkhL7aGCsOr/C56SJMy/BCZfxd1nWzAOxSDPgVsmerOBYfNqltV9/hWCqBywINIR+5dIg6JTJ72pcEpEjcYgXkE2YEFXV1JHnsKgbLWNlhScqb2UmyRkQyytRLtL+38TGxkxCflmO+5Z8CSSNY7GidjMIZ7Q4zMjA2n1nGrlTDkzwDCsw+wqFPGQA179cnfGWOWRVruj16z6XyvxvjJwbz0wQZ75XK5tKSb7FNyeIEs4TT4jk+S4dhPeAUC5y+bDYirYgM4GC7uEnztnZyaVWQ7B381AK4Qdrwt51ZqExKbQpTUNn+EjqoTwvqNj4kqx5QUCI0ThS/YkOxJCXmPUWZbhjpCg56i+2aB6CmK2JGhn57K5mj0MNdBXA4/WnwH6XoPWJzK5Nyu2zB3nAZp+S5hpQs+p1vN1/wsjk=';
const ED25519_PRINT = 'SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU';
const ECDSA_PRINT = 'SHA256:p2QAMXNIC1TJYWeIOttrVc98/R1BUFWu3/LiyKgUfQM';
const RSA_PRINT = 'SHA256:uNiVztksCsDhcc0u9e8BujQXVUpKZIDTMczCvj3tD2s';
const SCANNED = `# forja.local:22 SSH-2.0-OpenSSH_9.6\nforja.local ecdsa-sha2-nistp256 ${ECDSA}\nforja.local ssh-ed25519 ${ED25519}\n`;

/** Uma máquina cuja chave o `ssh` não conhece, que se resolve como ela mesma na porta 22. */
function unknownHost(resolved = 'hostname forja.local\nport 22\n', keys = SCANNED): Scenario {
  return {
    ssh: { 'forja.local': { stderr: UNKNOWN_KEY, code: 255 } },
    resolved: { 'forja.local': { stdout: resolved } },
    keyscan: { 'forja.local': { stdout: keys } },
  };
}

/** O diagnóstico de um `ssh` que sai com o que o roteiro manda. */
async function diagnosed(plan: Plan): Promise<unknown> {
  const { tunnel } = stage({ ssh: { 'forja.local': plan } });
  await closed(tunnel.dial(FORJA));
  return tunnel.diagnosis(FORJA);
}

/** O diagnóstico de um `ssh` que escreve a frase no erro e sai com o código. */
function left(said: string, code: number): Promise<unknown> {
  return diagnosed({ stderr: `${said}\n`, code });
}

/** A máquina que apresenta estas linhas ao keyscan (e cuja chave o `ssh` não conhece). */
function showing(...keys: readonly string[]): Scenario {
  return unknownHost('hostname forja.local\nport 22\n', `${keys.join('\n')}\n`);
}

/** A linha `hostkeyalgorithms` do `ssh -G` do OpenSSH 9.6 sem nada no config (copiada de uma execução de verdade). */
const DEFAULT_ALGORITHMS =
  'hostkeyalgorithms ssh-ed25519-cert-v01@openssh.com,ecdsa-sha2-nistp256-cert-v01@openssh.com,ecdsa-sha2-nistp384-cert-v01@openssh.com,ecdsa-sha2-nistp521-cert-v01@openssh.com,sk-ssh-ed25519-cert-v01@openssh.com,sk-ecdsa-sha2-nistp256-cert-v01@openssh.com,rsa-sha2-512-cert-v01@openssh.com,rsa-sha2-256-cert-v01@openssh.com,ssh-ed25519,ecdsa-sha2-nistp256,ecdsa-sha2-nistp384,ecdsa-sha2-nistp521,sk-ssh-ed25519@openssh.com,sk-ecdsa-sha2-nistp256@openssh.com,rsa-sha2-512,rsa-sha2-256';

/** As três chaves que uma máquina costuma apresentar, da mais fraca à mais forte. */
const ALL_KEYS = `forja.local ssh-rsa ${RSA}\nforja.local ecdsa-sha2-nistp256 ${ECDSA}\nforja.local ssh-ed25519 ${ED25519}\n`;

const INVALID = {
  ok: false,
  error: { code: 'invalid-address', message: 'O endereço da máquina não vale para o ssh.' },
};
const FAILED = 'Host key verification failed.';
const JUMPED =
  'A máquina fica atrás de um salto do ssh: daqui não dá para ler as chaves dela. Conecte uma vez pelo terminal e confira a chave por lá.';
/** A única chave que conta de cada tipo, como o teste a devolve. */
const ED_KEY = [{ type: 'ssh-ed25519', fingerprint: ED25519_PRINT }];
const ECDSA_KEY = [{ type: 'ecdsa-sha2-nistp256', fingerprint: ECDSA_PRINT }];
const RSA_KEY = [{ type: 'ssh-rsa', fingerprint: RSA_PRINT }];
const NOT_TRUSTED = { ok: true, value: { trusted: false } };
const TRUSTED = { ok: true, value: { trusted: true } };

describe('SshAdapter', () => {
  test('[SSH-BUS-U01] the wire is the ssh to the machine, with the fixed options and the fixed command, and carries what the other side says', async () => {
    const { tunnel, knownHosts, ran } = stage({ ssh: { 'forja.local': { pipe: await echo() } } });
    const stream = tunnel.dial(FORJA);
    const heard = new Promise<string>((resolve) => {
      stream.once('data', (chunk: Buffer) => resolve(chunk.toString()));
    });
    stream.write('oi');
    expect(await heard).toBe('oi');
    const known = `UserKnownHostsFile="${knownHosts}" ~/.ssh/known_hosts`;
    expect(ran('ssh')).toStrictEqual([
      [...FIXED, known, '-p', '2222', '-l', 'ana', '--', 'forja.local', COMMAND],
    ]);
    stream.destroy();
  });

  test('[SSH-BUS-U02] without a port or a user, the ones of the ssh config are left to the ssh', async () => {
    const { tunnel, knownHosts, ran } = stage({ ssh: { 'forja.local': { code: 255 } } });
    await closed(tunnel.dial(PLAIN));
    const known = `UserKnownHostsFile="${knownHosts}" ~/.ssh/known_hosts`;
    expect(ran('ssh')).toStrictEqual([[...FIXED, known, '--', 'forja.local', COMMAND]]);
  });

  test('[SSH-BUS-U03] a percent in the path of the known_hosts is doubled: the ssh reads it as a token', async () => {
    const odd = join(tempFolder(), 'Verbo 100% ADE', 'known_hosts');
    const { tunnel, ran } = stage({ ssh: { 'forja.local': { code: 255 } } }, { knownHosts: odd });
    await closed(tunnel.dial(PLAIN));
    const known = `UserKnownHostsFile="${odd.replace('100%', '100%%')}" ~/.ssh/known_hosts`;
    expect(ran('ssh')).toStrictEqual([[...FIXED, known, '--', 'forja.local', COMMAND]]);
  });

  test('[SSH-BUS-U04] a host key the ssh does not know is untrusted', async () => {
    expect(await left(UNKNOWN_KEY, 255)).toStrictEqual(fault('untrusted', FAILED));
  });

  test('[SSH-BUS-U05] a host key that changed is untrusted, and says it changed', async () => {
    expect(await left(CHANGED_KEY, 255)).toStrictEqual(fault('untrusted', FAILED, true));
  });

  test('[SSH-BUS-U06] no key of this machine accepted is unauthorized', async () => {
    const many =
      'Received disconnect from 10.0.0.7 port 22:2: Too many authentication failures\nDisconnected from 10.0.0.7 port 22\n';
    expect(await left(DENIED, 255)).toStrictEqual(fault('unauthorized', DENIED.trim()));
    expect(await left(many, 255)).toStrictEqual(
      fault('unauthorized', 'Disconnected from 10.0.0.7 port 22'),
    );
  });

  test('[SSH-BUS-U07] a command that does not exist there, or cannot run, is missing: by the code of the shell (127, 126)', async () => {
    const binary = '/home/ana/.local/share/verbo-ade-server/current/bin/verbo-ade-server';
    const bash = `bash: line 1: ${binary}: No such file or directory`;
    const dash = `sh: 1: exec: ${binary}: not found`;
    const locked = `bash: line 1: ${binary}: Permission denied`;
    expect(await left(bash, 127)).toStrictEqual(fault('missing', bash));
    expect(await left(dash, 127)).toStrictEqual(fault('missing', dash));
    expect(await left(locked, 126)).toStrictEqual(fault('missing', locked));
  });

  test('[SSH-BUS-U08] the pipe that found no server running there (code 69), or a socket that is not of the user (77), is stopped', async () => {
    const said = 'O servidor do Verbo não está rodando nesta máquina.';
    const foreign = 'O socket do servidor não é deste usuário.';
    expect(await left(said, 69)).toStrictEqual(fault('stopped', said));
    expect(await left(foreign, 77)).toStrictEqual(fault('stopped', foreign));
  });

  test('[SSH-BUS-U41] what the account of the machine writes never decides the state: the exit code comes first', async () => {
    const bashrc =
      'bash: fortune: command not found\n/home/ana/.bashrc: line 3: x: No such file or directory\n';
    const stopped = 'O servidor do Verbo não está rodando nesta máquina.';
    expect(await left(`${bashrc}${stopped}`, 69)).toStrictEqual(fault('stopped', stopped));
    expect(await left(bashrc, 1)).toStrictEqual(
      fault('offline', '/home/ana/.bashrc: line 3: x: No such file or directory'),
    );
    expect(await left(UNKNOWN_KEY, 1)).toStrictEqual(fault('offline', FAILED));
    expect(await left(CHANGED_KEY, 0)).toStrictEqual(fault('offline', FAILED));
    expect(await left(DENIED, 2)).toStrictEqual(fault('offline', DENIED.trim()));
    expect(await left(`${UNKNOWN_KEY}${bashrc}`, 127)).toStrictEqual(
      fault('missing', '/home/ana/.bashrc: line 3: x: No such file or directory'),
    );
  });

  test('[SSH-BUS-U09] a name that does not resolve, a refusal and a timeout are offline', async () => {
    const unresolved = 'ssh: Could not resolve hostname forja.local: Name or service not known';
    const refused = 'ssh: connect to host forja.local port 2222: Connection refused';
    const expired = 'ssh: connect to host forja.local port 2222: Connection timed out';
    expect(await left(unresolved, 255)).toStrictEqual(fault('offline', unresolved));
    expect(await left(refused, 255)).toStrictEqual(fault('offline', refused));
    expect(await left(expired, 255)).toStrictEqual(fault('offline', expired));
  });

  test('[SSH-BUS-U10] a file the ssh itself did not find (its code, 255) is offline, not a missing server', async () => {
    const said = "Can't open user config file /home/ana/.ssh/config: No such file or directory";
    expect(await left(said, 255)).toStrictEqual(fault('offline', said));
  });

  test('[SSH-BUS-U11] an ssh that leaves without a word is offline, with its code', async () => {
    expect(await diagnosed({ code: 1 })).toStrictEqual(
      fault('offline', 'O ssh saiu com o código 1, sem dizer o motivo.'),
    );
  });

  test('[SSH-BUS-U12] without the ssh on this machine, the wire is offline and says so', async () => {
    const missing = join(tempFolder(), 'no-ssh');
    const { tunnel } = stage({}, { ssh: [missing] });
    await closed(tunnel.dial(FORJA));
    expect(tunnel.diagnosis(FORJA)).toStrictEqual(
      fault('offline', `O ssh não rodou nesta máquina: spawn ${missing} ENOENT`),
    );
  });

  test('[SSH-BUS-U13] only the end of what the ssh wrote is kept: the last line says why', async () => {
    expect(await diagnosed({ noise: 20_000, stderr: DENIED, code: 255 })).toStrictEqual(
      fault('unauthorized', DENIED.trim()),
    );
  });

  test('[SSH-BUS-U14] a wire closed from here stops the ssh and leaves no fault behind', async () => {
    const { tunnel, play } = stage({ ssh: { 'forja.local': { stderr: DENIED, code: 255 } } });
    await closed(tunnel.dial(FORJA));
    play({ ssh: { 'forja.local': { hang: true } } });
    expect(tunnel.backoff(FORJA, 1)).toStrictEqual({ ok: true, value: null });
    const stream = tunnel.dial(FORJA);
    stream.destroy();
    await expect.poll(() => tunnel.diagnosis(FORJA)).toStrictEqual({ ok: true, value: null });
    expect(tunnel.backoff(FORJA, 1)).toStrictEqual({ ok: true, value: 1_000 });
  });

  test('[SSH-BUS-U42] forgetting an address drops its diagnosis: the next try starts clean', async () => {
    const { tunnel } = stage({ ssh: { 'forja.local': { stderr: DENIED, code: 255 } } });
    await closed(tunnel.dial(FORJA));
    expect(tunnel.forget(FORJA)).toStrictEqual({ ok: true, value: true });
    expect(tunnel.diagnosis(FORJA)).toStrictEqual({ ok: true, value: null });
    expect(tunnel.backoff(FORJA, 1)).toStrictEqual({ ok: true, value: 1_000 });
    expect(tunnel.forget(FORJA)).toStrictEqual({ ok: true, value: false });
  });

  test('[SSH-BUS-U43] stopping kills every ssh running, the wires and the probes, and leaves none behind', async () => {
    const { tunnel } = stage({ ssh: { 'forja.local': { hang: true } } });
    const wires = [closed(tunnel.dial(FORJA)), closed(tunnel.dial(PLAIN))];
    const probing = tunnel.probe(FORJA);
    expect(tunnel.stop()).toStrictEqual({ ok: true, value: 3 });
    expect(await Promise.all(wires)).toStrictEqual(['closed', 'closed']);
    expect(await probing).toStrictEqual(
      probed('offline', 'O teste foi interrompido: o app está fechando.'),
    );
    expect(tunnel.stop()).toStrictEqual({ ok: true, value: 0 });
    expect(tunnel.diagnosis(FORJA)).toStrictEqual({ ok: true, value: null });
  });

  test('[SSH-BUS-U44] a data folder with a quote or a line break in its path runs no ssh, and says the path does not work', async () => {
    const message =
      'A pasta de dados do app tem aspas ou uma quebra de linha no caminho: o ssh não consegue ler o known_hosts de lá. Mova a pasta de dados para um caminho sem esses caracteres.';
    const quoted = stage(unknownHost(), { knownHosts: '/home/ana/Verbo "ADE"/known_hosts' });
    expect(await quoted.tunnel.probe(PLAIN)).toStrictEqual({
      ok: false,
      error: { code: 'invalid-path', message },
    });
    expect(await quoted.tunnel.trust(PLAIN, [ED25519_PRINT])).toStrictEqual({
      ok: false,
      error: { code: 'trust-failed', message },
    });
    await closed(quoted.tunnel.dial(PLAIN));
    expect(quoted.tunnel.diagnosis(PLAIN)).toStrictEqual(
      fault('offline', `O ssh não rodou nesta máquina: ${message}`),
    );
    const broken = stage(unknownHost(), { knownHosts: '/home/ana/Verbo\nADE/known_hosts' });
    expect(await broken.tunnel.probe(PLAIN)).toStrictEqual({
      ok: false,
      error: { code: 'invalid-path', message },
    });
    expect([quoted.ran('ssh'), quoted.ran('keyscan'), broken.ran('ssh')]).toStrictEqual([
      [],
      [],
      [],
    ]);
  });

  test('[SSH-BUS-U40] who speaks through the wire only sees it end after the reason is kept', async () => {
    const { tunnel } = stage({ ssh: { 'forja.local': { stderr: DENIED, code: 255 } } });
    const stream = tunnel.dial(FORJA);
    const seen = new Promise<unknown>((resolve) => {
      stream.once('end', () => resolve(['end', tunnel.diagnosis(FORJA), tunnel.backoff(FORJA, 1)]));
      stream.once('close', () =>
        resolve(['close', tunnel.diagnosis(FORJA), tunnel.backoff(FORJA, 1)]),
      );
      stream.resume();
    });
    expect(await seen).toStrictEqual([
      'close',
      fault('unauthorized', DENIED.trim()),
      { ok: true, value: null },
    ]);
  });

  test('[SSH-BUS-U15] each address has its own diagnosis, and none before the first try', async () => {
    const { tunnel } = stage({ ssh: { 'forja.local': { stderr: DENIED, code: 255 } } });
    expect(tunnel.diagnosis(FORJA)).toStrictEqual({ ok: true, value: null });
    await closed(tunnel.dial(FORJA));
    expect(tunnel.diagnosis(PLAIN)).toStrictEqual({ ok: true, value: null });
    expect(tunnel.diagnosis({ ...FORJA, port: 22 })).toStrictEqual({ ok: true, value: null });
  });

  test('[SSH-BUS-U16] an address the ssh would read as an option never runs it', async () => {
    const hostile = at('-oProxyCommand=touch /tmp/x');
    const { tunnel, ran } = stage({});
    await closed(tunnel.dial(hostile));
    await closed(tunnel.dial({ host: 'forja.local', user: '-oProxyCommand=x', port: null }));
    expect(ran('ssh')).toStrictEqual([]);
    expect(await tunnel.probe(hostile)).toStrictEqual(INVALID);
    expect(await tunnel.trust(hostile, [ED25519_PRINT])).toStrictEqual(INVALID);
    expect(ran('ssh')).toStrictEqual([]);
    expect(ran('keyscan')).toStrictEqual([]);
  });

  test('[SSH-BUS-U17] a wire that may come back waits longer each time, up to thirty seconds', async () => {
    const { tunnel } = stage({ ssh: { 'forja.local': { code: 69 } } });
    expect(tunnel.backoff(FORJA, 1)).toStrictEqual({ ok: true, value: 1_000 });
    await closed(tunnel.dial(FORJA));
    expect(
      [1, 2, 3, 4, 5, 6, 7, 40].map((attempts) => tunnel.backoff(FORJA, attempts)),
    ).toStrictEqual(
      [1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000, 30_000].map((value) => ({
        ok: true,
        value,
      })),
    );
  });

  test('[SSH-BUS-U18] a failure that does not solve itself is not tried again', async () => {
    const untrusted = stage({ ssh: { 'forja.local': { stderr: UNKNOWN_KEY, code: 255 } } });
    await closed(untrusted.tunnel.dial(FORJA));
    expect(untrusted.tunnel.backoff(FORJA, 1)).toStrictEqual({ ok: true, value: null });
    const unauthorized = stage({ ssh: { 'forja.local': { stderr: DENIED, code: 255 } } });
    await closed(unauthorized.tunnel.dial(FORJA));
    expect(unauthorized.tunnel.backoff(FORJA, 1)).toStrictEqual({ ok: true, value: null });
    const missing = stage({ ssh: { 'forja.local': { code: 127 } } });
    await closed(missing.tunnel.dial(FORJA));
    expect(missing.tunnel.backoff(FORJA, 1)).toStrictEqual({ ok: true, value: null });
    expect(missing.tunnel.backoff(PLAIN, 1)).toStrictEqual({ ok: true, value: 1_000 });
  });

  test('[SSH-BUS-U19] probing says hello through the wire, and a welcome is ready, with who answered', async () => {
    const far = await remote(WELCOME);
    const { tunnel, ran } = stage({ ssh: { 'forja.local': { pipe: far.path } } });
    expect(await tunnel.probe(FORJA)).toStrictEqual({
      ok: true,
      value: { outcome: 'ready', detail: '', keys: [], changed: false, server: SERVER },
    });
    expect(far.frames).toStrictEqual([{ type: 'hello', protocol: { min: 2, max: 2 } }]);
    expect(ran('keyscan')).toStrictEqual([]);
    expect(tunnel.diagnosis(FORJA)).toStrictEqual({ ok: true, value: null });
  });

  test('[SSH-BUS-U20] a server that speaks another protocol is incompatible; another refusal is offline', async () => {
    const old = await remote(refusal('protocol-mismatch', 'O servidor fala as versões 1 a 1.'));
    const busy = await remote(refusal('full', 'Lotado.'));
    const { tunnel } = stage({
      ssh: { 'forja.local': { pipe: old.path }, 'porao.local': { pipe: busy.path } },
    });
    expect(await tunnel.probe(FORJA)).toStrictEqual(
      probed('incompatible', 'O servidor fala as versões 1 a 1.'),
    );
    expect(await tunnel.probe(at('porao.local'))).toStrictEqual(probed('offline', 'Lotado.'));
  });

  test('[SSH-BUS-U21] a wire that answers something else than the protocol is incompatible', async () => {
    const odd = await remote('{"type":"welcome"}');
    const { tunnel } = stage({ ssh: { 'forja.local': { pipe: odd.path } } });
    expect(await tunnel.probe(FORJA)).toStrictEqual(
      probed('incompatible', 'A máquina respondeu algo que esta versão do Verbo não entende.'),
    );
  });

  test('[SSH-BUS-U45] an account that writes to the output when it logs in is said so, not a version to update', async () => {
    const far = await remote(WELCOME);
    const dirty =
      'O que chegou pelo ssh não é a resposta do servidor do Verbo: a conta de lá escreve algo na saída ao entrar (confira o .bashrc e o .profile dela), e a conexão precisa da saída limpa.';
    const { tunnel } = stage({
      ssh: { 'forja.local': { banner: 'Bem-vinda à forja!\n', pipe: far.path } },
    });
    expect(await tunnel.probe(FORJA)).toStrictEqual(probed('offline', dirty));
    expect(await tunnel.trust(FORJA, [ED25519_PRINT])).toStrictEqual({
      ok: false,
      error: { code: 'unreachable', message: dirty },
    });
  });

  test('[SSH-BUS-U22] when the ssh falls before the server answers, probing says what is missing, and keeps nothing', async () => {
    const refused = 'ssh: connect to host d.local port 22: Connection refused';
    const { tunnel } = stage({
      ssh: {
        'a.local': { stderr: DENIED, code: 255 },
        'b.local': { code: 127 },
        'c.local': { code: 69 },
        'd.local': { stderr: `${refused}\n`, code: 255 },
      },
    });
    const outcomes = await Promise.all(
      ['a.local', 'b.local', 'c.local', 'd.local'].map((host) => tunnel.probe(at(host))),
    );
    expect(outcomes).toStrictEqual([
      probed('unauthorized', DENIED.trim()),
      probed('missing', 'O ssh saiu com o código 127, sem dizer o motivo.'),
      probed('stopped', 'O ssh saiu com o código 69, sem dizer o motivo.'),
      probed('offline', refused),
    ]);
    expect(tunnel.diagnosis(at('a.local'))).toStrictEqual({ ok: true, value: null });
    expect(tunnel.backoff(at('a.local'), 1)).toStrictEqual({ ok: true, value: 1_000 });
  });

  test('[SSH-BUS-U23] a machine that never answers is offline after the deadline', async () => {
    const { tunnel } = stage({ ssh: { 'forja.local': { hang: true } } }, { probeMs: 150 });
    expect(await tunnel.probe(FORJA)).toStrictEqual(
      probed('offline', 'A máquina não respondeu a tempo.'),
    );
  });

  test('[SSH-BUS-U24] an unknown host key brings one key only, the strongest the machine shows, with the fingerprint of ssh-keygen', async () => {
    const { tunnel, knownHosts, ran } = stage(unknownHost());
    expect(await tunnel.probe(PLAIN)).toStrictEqual(probed('untrusted', FAILED, ED_KEY));
    const known = `UserKnownHostsFile="${knownHosts}" ~/.ssh/known_hosts`;
    expect(ran('ssh')).toStrictEqual([
      [...FIXED, known, '--', 'forja.local', COMMAND],
      [...FIXED, known, '-G', '--', 'forja.local'],
    ]);
    expect(ran('keyscan')).toStrictEqual([['-T', '5', '-p', '22', '--', 'forja.local']]);
    expect(existsSync(knownHosts)).toBe(false);
  });

  test('[SSH-BUS-U25] the keys are read where the ssh really goes: the host name and the port of its config', async () => {
    const { tunnel, ran } = stage({
      ssh: { forja: { stderr: UNKNOWN_KEY, code: 255 } },
      resolved: { forja: { stdout: 'user ana\nhostname 10.0.0.7\nport 2200\nbatchmode yes\n' } },
      keyscan: { '10.0.0.7': { stdout: `[10.0.0.7]:2200 ssh-ed25519 ${ED25519}\n` } },
    });
    expect(await tunnel.probe({ host: 'forja', user: 'ana', port: null })).toStrictEqual(
      probed('untrusted', FAILED, ED_KEY),
    );
    expect(ran('keyscan')).toStrictEqual([['-T', '5', '-p', '2200', '--', '10.0.0.7']]);
  });

  test('[SSH-BUS-U26] a host key that changed also brings the key, and says it changed', async () => {
    const { tunnel } = stage({
      ...unknownHost(),
      ssh: { 'forja.local': { stderr: CHANGED_KEY, code: 255 } },
    });
    expect(await tunnel.probe(PLAIN)).toStrictEqual(probed('untrusted', FAILED, ED_KEY, true));
  });

  test('[SSH-BUS-U46] the key that counts is the first the ssh would take: ed25519, then ecdsa, then rsa', async () => {
    const rsa = `forja.local ssh-rsa ${RSA}`;
    const ecdsa = `forja.local ecdsa-sha2-nistp256 ${ECDSA}`;
    const ed25519 = `forja.local ssh-ed25519 ${ED25519}`;
    const all = stage(showing(rsa, ecdsa, ed25519));
    expect(await all.tunnel.probe(PLAIN)).toStrictEqual(probed('untrusted', FAILED, ED_KEY));
    const weaker = stage(showing(rsa, ecdsa));
    expect(await weaker.tunnel.probe(PLAIN)).toStrictEqual(probed('untrusted', FAILED, ECDSA_KEY));
    const weakest = stage(showing(rsa));
    expect(await weakest.tunnel.probe(PLAIN)).toStrictEqual(probed('untrusted', FAILED, RSA_KEY));
    const obsolete = stage(showing(`forja.local ssh-dss ${RSA}`));
    expect(await obsolete.tunnel.probe(PLAIN)).toStrictEqual(
      probed('untrusted', `${FAILED} Não deu para ler daqui as chaves que a máquina apresenta.`),
    );
  });

  test('[SSH-BUS-U47] when the ssh config of the person fixes another order, the key is the one the ssh will negotiate', async () => {
    const pinned = 'hostname forja.local\nport 22\nhostkeyalgorithms rsa-sha2-512,ssh-ed25519\n';
    const usual = `hostname forja.local\nport 22\n${DEFAULT_ALGORITHMS}\n`;
    const first = stage(unknownHost(pinned, ALL_KEYS));
    expect(await first.tunnel.probe(PLAIN)).toStrictEqual(probed('untrusted', FAILED, RSA_KEY));
    expect(await first.tunnel.trust(PLAIN, [ED25519_PRINT])).toStrictEqual(NOT_TRUSTED);
    expect(await first.tunnel.trust(PLAIN, [RSA_PRINT])).toStrictEqual(TRUSTED);
    expect(readFileSync(first.knownHosts, 'utf8')).toBe(`forja.local ssh-rsa ${RSA}\n`);
    const second = stage(unknownHost(usual, ALL_KEYS));
    expect(await second.tunnel.probe(PLAIN)).toStrictEqual(probed('untrusted', FAILED, ED_KEY));
  });

  test('[SSH-BUS-U27] behind a jump of the ssh the keys cannot be read from here, and the detail says so', async () => {
    const jumped = stage(
      unknownHost('hostname 10.0.0.9\nport 22\nproxyjump bastion.example.com\n'),
    );
    expect(await jumped.tunnel.probe(PLAIN)).toStrictEqual(
      probed('untrusted', `${FAILED} ${JUMPED}`),
    );
    expect(jumped.ran('keyscan')).toStrictEqual([]);
    const commanded = stage(unknownHost('hostname 10.0.0.9\nport 22\nproxycommand nc %h %p\n'));
    expect(await commanded.tunnel.probe(PLAIN)).toStrictEqual(
      probed('untrusted', `${FAILED} ${JUMPED}`),
    );
    expect(commanded.ran('keyscan')).toStrictEqual([]);
    const direct = stage(unknownHost('hostname forja.local\nport 22\nproxyjump none\n'));
    expect(await direct.tunnel.probe(PLAIN)).toStrictEqual(probed('untrusted', FAILED, ED_KEY));
  });

  test('[SSH-BUS-U28] keys that cannot be read, or an address the ssh resolves to something odd, bring no key', async () => {
    const unresolved = `${FAILED} Não deu para saber onde o ssh acha esta máquina.`;
    const silent = stage(unknownHost('hostname forja.local\nport 22\n', ''));
    expect(await silent.tunnel.probe(PLAIN)).toStrictEqual(
      probed('untrusted', `${FAILED} Não deu para ler daqui as chaves que a máquina apresenta.`),
    );
    const odd = stage(unknownHost('hostname -oProxyCommand=x\nport 22\n'));
    expect(await odd.tunnel.probe(PLAIN)).toStrictEqual(probed('untrusted', unresolved));
    expect(odd.ran('keyscan')).toStrictEqual([]);
    const portless = stage(unknownHost('hostname forja.local\nport 0\n'));
    expect(await portless.tunnel.probe(PLAIN)).toStrictEqual(probed('untrusted', unresolved));
    expect(portless.ran('keyscan')).toStrictEqual([]);
  });

  test('[SSH-BUS-U29] a line of the keyscan out of the format is never a key', async () => {
    const lines = [
      '# forja.local:22 SSH-2.0-OpenSSH_9.6',
      `@cert-authority * ssh-ed25519 ${ED25519}`,
      `forja.local ssh-ed25519 ${ED25519} sobra`,
      'forja.local ssh-ed25519 não-é-base64',
      `forja.local SSH_ED25519 ${ED25519}`,
      'forja.local ssh-ed25519',
      '',
      `forja.local ssh-ed25519 ${ED25519}`,
      `forja.local ssh-ed25519 ${ED25519}`,
    ];
    const { tunnel } = stage(
      unknownHost('hostname forja.local\nport 22\n', `${lines.join('\n')}\n`),
    );
    expect(await tunnel.probe(PLAIN)).toStrictEqual(probed('untrusted', FAILED, ED_KEY));
  });

  test('[SSH-BUS-U30] trusting keeps, in the known_hosts of the app only, the one key the person checked: a single line', async () => {
    const { tunnel, knownHosts } = stage(unknownHost());
    expect(await tunnel.trust(PLAIN, [ED25519_PRINT])).toStrictEqual(TRUSTED);
    expect(readFileSync(knownHosts, 'utf8')).toBe(`forja.local ssh-ed25519 ${ED25519}\n`);
    expect(statSync(knownHosts).mode % 0o1000).toBe(0o600);
  });

  test('[SSH-BUS-U31] out of the port 22 the line is kept as the ssh looks it up: [host]:port, of the real host name', async () => {
    const { tunnel, knownHosts } = stage({
      ssh: { forja: { stderr: UNKNOWN_KEY, code: 255 } },
      resolved: { forja: { stdout: 'hostname 10.0.0.7\nport 2200\n' } },
      keyscan: { '10.0.0.7': { stdout: `[10.0.0.7]:2200 ssh-ed25519 ${ED25519}\n` } },
    });
    expect(await tunnel.trust(at('forja'), [ED25519_PRINT])).toStrictEqual(TRUSTED);
    expect(readFileSync(knownHosts, 'utf8')).toBe(`[10.0.0.7]:2200 ssh-ed25519 ${ED25519}\n`);
  });

  test('[SSH-BUS-U32] with a HostKeyAlias the ssh looks up that name alone, without the port, and so is the line', async () => {
    const { tunnel, knownHosts } = stage({
      ssh: { forja: { stderr: UNKNOWN_KEY, code: 255 } },
      resolved: {
        forja: { stdout: 'hostname 10.0.0.7\nport 2200\nhostkeyalias chave-da-forja\n' },
      },
      keyscan: { '10.0.0.7': { stdout: `[10.0.0.7]:2200 ssh-ed25519 ${ED25519}\n` } },
    });
    expect(await tunnel.trust(at('forja'), [ED25519_PRINT])).toStrictEqual(TRUSTED);
    expect(readFileSync(knownHosts, 'utf8')).toBe(`chave-da-forja ssh-ed25519 ${ED25519}\n`);
  });

  test('[SSH-BUS-U33] when the machine shows no key the person checked, nothing is trusted and nothing is written', async () => {
    const { tunnel, knownHosts } = stage(unknownHost());
    expect(await tunnel.trust(PLAIN, [RSA_PRINT])).toStrictEqual(NOT_TRUSTED);
    expect(existsSync(knownHosts)).toBe(false);
  });

  test('[SSH-BUS-U48] the fingerprint checked of another key the machine also prints does not trust it: nothing is written', async () => {
    const { tunnel, knownHosts } = stage(unknownHost('hostname forja.local\nport 22\n', ALL_KEYS));
    expect(await tunnel.trust(PLAIN, [RSA_PRINT])).toStrictEqual(NOT_TRUSTED);
    expect(await tunnel.trust(PLAIN, [RSA_PRINT, ECDSA_PRINT])).toStrictEqual(NOT_TRUSTED);
    expect(existsSync(knownHosts)).toBe(false);
    expect(await tunnel.trust(PLAIN, [RSA_PRINT, ECDSA_PRINT, ED25519_PRINT])).toStrictEqual(
      TRUSTED,
    );
    expect(readFileSync(knownHosts, 'utf8')).toBe(`forja.local ssh-ed25519 ${ED25519}\n`);
  });

  test('[SSH-BUS-U34] the lines already kept stay, and a line is never kept twice', async () => {
    const { tunnel, knownHosts } = stage(unknownHost());
    mkdirSync(join(knownHosts, '..'), { recursive: true });
    writeFileSync(knownHosts, `outra.local ssh-ed25519 ${ED25519}\n`);
    await tunnel.trust(PLAIN, [ED25519_PRINT]);
    await tunnel.trust(PLAIN, [ED25519_PRINT, ECDSA_PRINT]);
    expect(readFileSync(knownHosts, 'utf8')).toBe(
      `outra.local ssh-ed25519 ${ED25519}\nforja.local ssh-ed25519 ${ED25519}\n`,
    );
  });

  test('[SSH-BUS-U35] two machines trusted at the same time are both kept', async () => {
    const { tunnel, knownHosts } = stage({
      ssh: {
        'forja.local': { stderr: UNKNOWN_KEY, code: 255 },
        'porao.local': { stderr: UNKNOWN_KEY, code: 255 },
      },
      resolved: {
        'forja.local': { stdout: 'hostname forja.local\nport 22\n' },
        'porao.local': { stdout: 'hostname porao.local\nport 22\n' },
      },
      keyscan: {
        'forja.local': { stdout: `forja.local ssh-ed25519 ${ED25519}\n` },
        'porao.local': { stdout: `porao.local ecdsa-sha2-nistp256 ${ECDSA}\n` },
      },
    });
    await Promise.all([
      tunnel.trust(PLAIN, [ED25519_PRINT]),
      tunnel.trust(at('porao.local'), [ECDSA_PRINT]),
    ]);
    expect(readFileSync(knownHosts, 'utf8').trim().split('\n').toSorted()).toStrictEqual([
      `forja.local ssh-ed25519 ${ED25519}`,
      `porao.local ecdsa-sha2-nistp256 ${ECDSA}`,
    ]);
  });

  test('[SSH-BUS-U36] a host key that changed is never accepted from here', async () => {
    const { tunnel, knownHosts, ran } = stage({
      ...unknownHost(),
      ssh: { 'forja.local': { stderr: CHANGED_KEY, code: 255 } },
    });
    expect(await tunnel.trust(PLAIN, [ED25519_PRINT])).toStrictEqual({
      ok: false,
      error: {
        code: 'host-key-changed',
        message:
          'A chave desta máquina mudou desde a última vez. Confira com quem cuida dela e troque a chave guardada pelo terminal: a interface não aceita uma chave que mudou.',
      },
    });
    expect(existsSync(knownHosts)).toBe(false);
    expect(ran('keyscan')).toStrictEqual([]);
  });

  test('[SSH-BUS-U37] a machine whose key the ssh already accepts needs nothing written', async () => {
    const far = await remote(WELCOME);
    const { tunnel, knownHosts, ran } = stage({
      ssh: { 'forja.local': { pipe: far.path }, 'porao.local': { stderr: DENIED, code: 255 } },
    });
    expect(await tunnel.trust(PLAIN, [ED25519_PRINT])).toStrictEqual(TRUSTED);
    expect(await tunnel.trust(at('porao.local'), [ED25519_PRINT])).toStrictEqual(TRUSTED);
    expect(existsSync(knownHosts)).toBe(false);
    expect(ran('keyscan')).toStrictEqual([]);
  });

  test('[SSH-BUS-U38] a machine that cannot be reached, or whose keys cannot be read, is not trusted', async () => {
    const refused = 'ssh: connect to host forja.local port 22: Connection refused';
    const away = stage({ ssh: { 'forja.local': { stderr: `${refused}\n`, code: 255 } } });
    expect(await away.tunnel.trust(PLAIN, [ED25519_PRINT])).toStrictEqual({
      ok: false,
      error: { code: 'unreachable', message: refused },
    });
    const jumped = stage(
      unknownHost('hostname 10.0.0.9\nport 22\nproxyjump bastion.example.com\n'),
    );
    expect(await jumped.tunnel.trust(PLAIN, [ED25519_PRINT])).toStrictEqual({
      ok: false,
      error: { code: 'unreadable-keys', message: JUMPED },
    });
    expect(existsSync(jumped.knownHosts)).toBe(false);
  });

  test('[SSH-BUS-U39] a known_hosts that cannot be written fails the trust, and what was there stays', async () => {
    const { tunnel, folder, knownHosts } = stage(unknownHost());
    writeFileSync(join(folder, 'private'), 'um arquivo no lugar da pasta');
    expect(await tunnel.trust(PLAIN, [ED25519_PRINT])).toStrictEqual({
      ok: false,
      error: { code: 'trust-failed', message: `ENOTDIR: not a directory, open '${knownHosts}'` },
    });
    expect(readFileSync(join(folder, 'private'), 'utf8')).toBe('um arquivo no lugar da pasta');
  });
});
