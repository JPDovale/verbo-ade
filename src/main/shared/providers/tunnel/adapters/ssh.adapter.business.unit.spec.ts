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
 * do servidor faz do outro lado); com `-G`, escreve como o endereço se resolve.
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
      existsSync(join(folder, `${role}.jsonl`))
        ? JSON.parse(
            `[${readFileSync(join(folder, `${role}.jsonl`), 'utf8')
              .trim()
              .split('\n')
              .join(',')}]`,
          )
        : [],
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

/** Um servidor do Verbo de mentira, num socket do Unix: responde ao `hello` com o quadro dado. */
async function remote(answer: unknown): Promise<Remote> {
  const path = join(tempFolder(), 'server.sock');
  const http: Server = createServer();
  const wss = new WebSocketServer({ server: http });
  servers.push({ close: () => wss.clients.forEach((client) => client.terminate()) }, wss, http);
  const frames: unknown[] = [];
  wss.on('connection', (socket) => {
    socket.on('message', (raw) => {
      frames.push(JSON.parse(raw.toString()));
      socket.send(typeof answer === 'string' ? answer : JSON.stringify(answer));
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
const WELCOME = {
  type: 'welcome',
  protocol: 2,
  range: { min: 2, max: 2 },
  capabilities: ['events'],
  server: SERVER,
};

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
const ED25519_PRINT = 'SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU';
const ECDSA_PRINT = 'SHA256:p2QAMXNIC1TJYWeIOttrVc98/R1BUFWu3/LiyKgUfQM';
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

const INVALID = {
  ok: false,
  error: { code: 'invalid-address', message: 'O endereço da máquina não vale para o ssh.' },
};
const FAILED = 'Host key verification failed.';
const JUMPED =
  'A máquina fica atrás de um salto do ssh: daqui não dá para ler as chaves dela. Conecte uma vez pelo terminal e confira a chave por lá.';
const BOTH_KEYS = [
  { type: 'ecdsa-sha2-nistp256', fingerprint: ECDSA_PRINT },
  { type: 'ssh-ed25519', fingerprint: ED25519_PRINT },
];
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
    expect(await diagnosed({ stderr: UNKNOWN_KEY, code: 255 })).toStrictEqual(
      fault('untrusted', FAILED),
    );
  });

  test('[SSH-BUS-U05] a host key that changed is untrusted, and says it changed', async () => {
    expect(await diagnosed({ stderr: CHANGED_KEY, code: 255 })).toStrictEqual(
      fault('untrusted', FAILED, true),
    );
  });

  test('[SSH-BUS-U06] no key of this machine accepted is unauthorized', async () => {
    const many =
      'Received disconnect from 10.0.0.7 port 22:2: Too many authentication failures\nDisconnected from 10.0.0.7 port 22\n';
    expect(await diagnosed({ stderr: DENIED, code: 255 })).toStrictEqual(
      fault('unauthorized', DENIED.trim()),
    );
    expect(await diagnosed({ stderr: many, code: 255 })).toStrictEqual(
      fault('unauthorized', 'Disconnected from 10.0.0.7 port 22'),
    );
  });

  test('[SSH-BUS-U07] a command that does not exist there is missing, by the code of the shell or by what it wrote', async () => {
    const binary = '/home/ana/.local/share/verbo-ade-server/current/bin/verbo-ade-server';
    const bash = `bash: line 1: ${binary}: No such file or directory`;
    const dash = `sh: 1: exec: ${binary}: not found`;
    const locked = `bash: line 1: ${binary}: Permission denied`;
    expect(await diagnosed({ stderr: `${bash}\n`, code: 127 })).toStrictEqual(
      fault('missing', bash),
    );
    expect(await diagnosed({ stderr: `${dash}\n`, code: 2 })).toStrictEqual(fault('missing', dash));
    expect(await diagnosed({ stderr: `${locked}\n`, code: 126 })).toStrictEqual(
      fault('missing', locked),
    );
  });

  test('[SSH-BUS-U08] the pipe that found no server running there (code 69) is stopped', async () => {
    const said = 'O servidor do Verbo não está rodando nesta máquina.';
    expect(await diagnosed({ stderr: `${said}\n`, code: 69 })).toStrictEqual(
      fault('stopped', said),
    );
  });

  test('[SSH-BUS-U09] a name that does not resolve, a refusal and a timeout are offline', async () => {
    const unresolved = 'ssh: Could not resolve hostname forja.local: Name or service not known';
    const refused = 'ssh: connect to host forja.local port 2222: Connection refused';
    const expired = 'ssh: connect to host forja.local port 2222: Connection timed out';
    expect(await diagnosed({ stderr: `${unresolved}\n`, code: 255 })).toStrictEqual(
      fault('offline', unresolved),
    );
    expect(await diagnosed({ stderr: `${refused}\n`, code: 255 })).toStrictEqual(
      fault('offline', refused),
    );
    expect(await diagnosed({ stderr: `${expired}\n`, code: 255 })).toStrictEqual(
      fault('offline', expired),
    );
  });

  test('[SSH-BUS-U10] a file the ssh itself did not find (its code, 255) is offline, not a missing server', async () => {
    const said = "Can't open user config file /home/ana/.ssh/config: No such file or directory";
    expect(await diagnosed({ stderr: `${said}\n`, code: 255 })).toStrictEqual(
      fault('offline', said),
    );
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
    const stream = tunnel.dial(FORJA);
    stream.destroy();
    await expect.poll(() => tunnel.diagnosis(FORJA)).toStrictEqual({ ok: true, value: null });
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
    const mismatch = { code: 'protocol-mismatch', message: 'O servidor fala as versões 1 a 1.' };
    const old = await remote({ type: 'refused', error: mismatch });
    const busy = await remote({ type: 'refused', error: { code: 'full', message: 'Lotado.' } });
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

  test('[SSH-BUS-U24] an unknown host key brings the keys the machine shows, with the fingerprints of ssh-keygen', async () => {
    const { tunnel, knownHosts, ran } = stage(unknownHost());
    expect(await tunnel.probe(PLAIN)).toStrictEqual(probed('untrusted', FAILED, BOTH_KEYS));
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
      probed('untrusted', FAILED, [{ type: 'ssh-ed25519', fingerprint: ED25519_PRINT }]),
    );
    expect(ran('keyscan')).toStrictEqual([['-T', '5', '-p', '2200', '--', '10.0.0.7']]);
  });

  test('[SSH-BUS-U26] a host key that changed also brings the keys, and says it changed', async () => {
    const { tunnel } = stage({
      ...unknownHost(),
      ssh: { 'forja.local': { stderr: CHANGED_KEY, code: 255 } },
    });
    expect(await tunnel.probe(PLAIN)).toStrictEqual(probed('untrusted', FAILED, BOTH_KEYS, true));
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
    expect(await direct.tunnel.probe(PLAIN)).toStrictEqual(probed('untrusted', FAILED, BOTH_KEYS));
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
    expect(await tunnel.probe(PLAIN)).toStrictEqual(
      probed('untrusted', FAILED, [{ type: 'ssh-ed25519', fingerprint: ED25519_PRINT }]),
    );
  });

  test('[SSH-BUS-U30] trusting keeps, in the known_hosts of the app only, the lines whose fingerprint the person checked', async () => {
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
    expect(
      await tunnel.trust(PLAIN, ['SHA256:uNiVztksCsDhcc0u9e8BujQXVUpKZIDTMczCvj3tD2s']),
    ).toStrictEqual({ ok: true, value: { trusted: false } });
    expect(existsSync(knownHosts)).toBe(false);
  });

  test('[SSH-BUS-U34] the lines already kept stay, and a line is never kept twice', async () => {
    const { tunnel, knownHosts } = stage(unknownHost());
    mkdirSync(join(knownHosts, '..'), { recursive: true });
    writeFileSync(knownHosts, `outra.local ssh-ed25519 ${ED25519}\n`);
    await tunnel.trust(PLAIN, [ED25519_PRINT]);
    await tunnel.trust(PLAIN, [ED25519_PRINT, ECDSA_PRINT]);
    expect(readFileSync(knownHosts, 'utf8')).toBe(
      [
        `outra.local ssh-ed25519 ${ED25519}`,
        `forja.local ssh-ed25519 ${ED25519}`,
        `forja.local ecdsa-sha2-nistp256 ${ECDSA}`,
        '',
      ].join('\n'),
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
