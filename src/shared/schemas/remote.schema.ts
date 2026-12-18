import { z } from 'zod';
import { storedFile } from '../kernel/stored';
import { slugSchema } from './agent.schema';
import { providerSchema } from './connection.schema';
import { machineOccupancySchema, machineUsageSchema } from './machine.schema';
import { serverInfoSchema } from './wire.schema';

/** O id da máquina onde a interface roda (o servidor do socket local): nenhuma remota o usa. */
export const LOCAL_MACHINE = 'local';

/**
 * O endereço de uma máquina para o `ssh`: um nome, um IP ou um apelido do `~/.ssh/config`. Só letras,
 * dígitos, `.`, `_`, `:` e `-`, e nunca começa com `-`: o valor vira um argumento do `ssh`, e um que
 * começasse com `-` seria lido como uma opção dele (`-oProxyCommand=…` roda um comando).
 */
export const remoteHostSchema = z
  .string()
  .max(253)
  .regex(/^[A-Za-z0-9_:][A-Za-z0-9._:-]*$/, 'Use o nome, o IP ou o apelido do ssh da máquina.');

/** O usuário do `ssh` na máquina: como um usuário do Unix, sem espaço nem `-` no começo. */
export const remoteUserSchema = z
  .string()
  .max(64)
  .regex(/^[A-Za-z_][A-Za-z0-9._-]*$/, 'Use o usuário do ssh, sem espaços.');

/** A porta do `ssh` na máquina. */
export const remotePortSchema = z.number().int().min(1).max(65535);

/** Onde o `ssh` acha a máquina: sem usuário ou sem porta, valem os do `~/.ssh/config` (ou os padrões). */
export const remoteAddressSchema = z.strictObject({
  host: remoteHostSchema,
  user: remoteUserSchema.nullable(),
  port: remotePortSchema.nullable(),
});

export type RemoteAddress = z.infer<typeof remoteAddressSchema>;

/** O nome que a pessoa dá à máquina (o que aparece na faixa de contextos e na barra de status). */
export const remoteNameSchema = z.string().trim().min(1).max(40);

/**
 * Uma máquina remota ligada a esta interface: o servidor do Verbo roda nela sem interface
 * (headless), e a conexão vai por um túnel de `ssh` até o socket local dele.
 */
export const remoteSchema = z.strictObject({
  id: slugSchema,
  name: remoteNameSchema,
  ...remoteAddressSchema.shape,
});

export type Remote = z.infer<typeof remoteSchema>;

/** O `remotes.yaml` da pasta privada do servidor desta máquina: as máquinas remotas que a pessoa ligou. */
const remotesFileSchema = z.strictObject({
  version: z.literal(1),
  remotes: z.array(remoteSchema),
});

export type RemotesFile = z.infer<typeof remotesFileSchema>;

export const remotesFileStored = storedFile(remotesFileSchema, 1, {});

/**
 * Como a interface está com uma máquina:
 * - `connected`: conversando com o servidor dela;
 * - `connecting`: tentando (a primeira vez, ou voltando de uma queda);
 * - `offline`: a máquina não respondeu (rede, nome, porta): tenta de novo sozinha;
 * - `untrusted`: a chave da máquina não é conhecida (ou mudou): a pessoa confere e confia;
 * - `unauthorized`: o `ssh` não aceitou nenhuma chave desta máquina;
 * - `missing`: o servidor do Verbo não está instalado nela;
 * - `stopped`: está instalado, mas não está rodando;
 * - `incompatible`: o servidor de lá fala outra versão do protocolo.
 *
 * De `untrusted` em diante nada é tentado de novo sozinho: a pessoa resolve e pede a reconexão.
 */
const remoteStateSchema = z.enum([
  'connected',
  'connecting',
  'offline',
  'untrusted',
  'unauthorized',
  'missing',
  'stopped',
  'incompatible',
]);

export type RemoteState = z.infer<typeof remoteStateSchema>;

/**
 * Um limite da máquina: o número (`null`, sem limite; sem o campo, não lido: a leitura falhou, ainda
 * não chegou ou o servidor de lá, mais velho, não tem `machine:limits`) e a ocupação dele (`null`,
 * sem leitura).
 */
const machineJobSchema = z.strictObject({
  limit: z.number().int().positive().nullable().optional(),
  occupancy: machineOccupancySchema.nullable(),
});

export type MachineJob = z.infer<typeof machineJobSchema>;

/**
 * Os limites de testes, de sandboxes e de comandos da fila de uma máquina, com a ocupação de cada um,
 * somando os projetos. Os comandos só vêm quando a ocupação deles foi lida (um servidor mais velho,
 * sem a operação, não os diz).
 */
const machineJobsSchema = z.strictObject({
  tests: machineJobSchema,
  sandboxes: machineJobSchema,
  commands: machineJobSchema.optional(),
});

export type MachineJobs = z.infer<typeof machineJobsSchema>;

/** Os três limites da máquina: as execuções de testes, os sandboxes no ar e os comandos da fila. */
export type MachineJobKind = keyof MachineJobs;

/**
 * Uma conta conectada numa máquina: a de um provedor de agentes (com o status do login: `null`
 * enquanto ele é conferido) ou a da hospedagem do código (sempre com o login de quem entrou).
 */
const machineAccountSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('provider'),
    id: slugSchema,
    provider: providerSchema,
    label: z.string().min(1),
    status: z.strictObject({ signedIn: z.boolean(), detail: z.string() }).nullable(),
  }),
  z.strictObject({
    kind: z.literal('code-host'),
    id: slugSchema,
    host: slugSchema,
    login: z.string().min(1),
  }),
]);

export type MachineAccount = z.infer<typeof machineAccountSchema>;

/**
 * Como o servidor de uma máquina está com a versão da interface (`version`):
 * - `current`: na mesma versão (a local é sempre `current`);
 * - `syncing`: conferindo ou instalando a versão da interface;
 * - `downloading`: baixando o pacote dela (`received` e `total`, em bytes, quando se sabe);
 * - `waiting`: instalada, esperando os turnos de lá acabarem para reiniciar;
 * - `failed`: não deu (`reason` diz por quê: o código do erro, ou `contested`, quando outra
 *   interface trocou a versão de lá depois da sincronização desta sessão);
 * - `manual`: o servidor de lá não sabe se atualizar (anterior a esta operação): só à mão;
 * - `unavailable`: não se sincroniza (`reason`: `development`, uma interface de desenvolvimento;
 *   `app`, o servidor de lá é o de um app, que segue o app dele).
 */
const machineSyncSchema = z.strictObject({
  state: z.enum([
    'current',
    'syncing',
    'downloading',
    'waiting',
    'failed',
    'manual',
    'unavailable',
  ]),
  version: z.string().min(1),
  received: z.number().int().nonnegative().nullable(),
  total: z.number().int().nonnegative().nullable(),
  reason: z.string().nullable(),
});

export type MachineSync = z.infer<typeof machineSyncSchema>;
export type SyncState = MachineSync['state'];

/**
 * Os motivos de `failed` que não seguram a remota: o pacote não veio (não achado, o download caiu,
 * ou o `.sha256` não bate), e nada foi instalado. O servidor de lá segue inteiro na versão dele.
 */
const DOWNLOAD_FAILURES: ReadonlySet<string> = new Set([
  'not-found',
  'download-failed',
  'checksum-mismatch',
]);

/**
 * Se a sincronização (sem ela, como `current`) segura a remota, que então não recebe trabalho: em
 * `syncing` e `downloading`, a versão dela está mudando; em `failed`, a instalação não ficou
 * (`install-failed`), outra versão está a caminho (`upgrade-busy`), outra interface trocou a versão
 * (`contested`), ou o motivo não se sabe. Uma falha ao baixar o pacote não segura: nada foi
 * instalado, e o servidor de lá segue inteiro na versão dele, como em `manual`. Em `manual` e
 * `unavailable` ela segue em uso, só com o aviso. Em `waiting` também: a versão nova já está ao
 * lado, o servidor de agora segue atendendo, e o reinício só vem quando os turnos de lá acabam (um
 * deles pode estar esperando a pessoa responder).
 */
export function syncBlocks(sync: MachineSync | undefined): boolean {
  if (sync === undefined) return false;
  if (sync.state === 'syncing' || sync.state === 'downloading') return true;
  return sync.state === 'failed' && !DOWNLOAD_FAILURES.has(sync.reason ?? '');
}

/**
 * Uma máquina como a interface a mostra: a local (`local: true`, com o id `local`), primeiro, e as
 * remotas. `address` é o endereço por extenso (`usuario@maquina:porta`; `null` na local), `server`
 * quem respondeu lá, `usage` a CPU e a memória dela agora (`null` sem conexão) e `focused` se é a
 * máquina do contexto escolhido (a que recebe as chamadas da interface). `sync` diz como o servidor
 * dela está com a versão da interface (sem ele, como `current`). Conectada, `jobs` e `accounts`
 * trazem os limites e as contas dela, quando já foram lidos.
 */
export const machineViewSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  local: z.boolean(),
  address: z.string().nullable(),
  state: remoteStateSchema,
  /** O que o `ssh` (ou o servidor) disse, quando a conexão não está de pé. */
  error: z.string().nullable(),
  server: serverInfoSchema.nullable(),
  usage: machineUsageSchema.nullable(),
  focused: z.boolean(),
  sync: machineSyncSchema.optional(),
  /** Os limites de testes, de sandboxes e de comandos, com a ocupação (sem leitura, ou desconectada, não vem). */
  jobs: machineJobsSchema.optional(),
  /** As contas conectadas nela (sem leitura, ou desconectada, não vem). */
  accounts: z.array(machineAccountSchema).optional(),
});

export type MachineView = z.infer<typeof machineViewSchema>;

/** A impressão digital de uma chave de host, como o `ssh` a mostra (`SHA256:…`). */
export const fingerprintSchema = z
  .string()
  .regex(/^SHA256:[A-Za-z0-9+/]{43}$/, 'Use a impressão digital SHA256 da chave.');

/** Uma chave que a máquina apresenta: o tipo (`ssh-ed25519`…) e a impressão digital. */
const hostKeySchema = z.strictObject({
  type: z.string().min(1).max(64),
  fingerprint: fingerprintSchema,
});

export type HostKey = z.infer<typeof hostKeySchema>;

/**
 * O teste de um endereço, antes de ligar a máquina: `ready` (o servidor respondeu: `server` diz
 * quem é) ou o que falta, com os mesmos nomes dos estados. Em `untrusted`, `keys` traz as chaves que
 * a máquina apresenta (vazio quando não dá para lê-las daqui, como atrás de um salto) e `changed`
 * diz que já havia outra chave guardada para ela: nesse caso nada é aceito pela interface.
 */
export const remoteProbeSchema = z.strictObject({
  outcome: z.enum([
    'ready',
    'offline',
    'untrusted',
    'unauthorized',
    'missing',
    'stopped',
    'incompatible',
  ]),
  /** O que o `ssh` (ou o servidor) disse, para a pessoa. */
  detail: z.string(),
  keys: z.array(hostKeySchema),
  changed: z.boolean(),
  server: serverInfoSchema.nullable(),
});

export type RemoteProbe = z.infer<typeof remoteProbeSchema>;

/** Uma pasta da máquina do servidor, para escolher um projeto nela sem o diálogo do sistema. */
const browsedFolderSchema = z.strictObject({
  name: z.string().min(1),
  path: z.string().min(1),
  /** A pasta é a raiz de um repositório git. */
  repository: z.boolean(),
});

/**
 * O conteúdo de uma pasta da máquina do servidor: o caminho dela, o da pasta de cima (`null` na raiz)
 * e as pastas de dentro, em ordem alfabética, sem as ocultas. `truncated` diz que a pasta tem mais
 * pastas do que as devolvidas (o servidor para de ler no limite).
 */
export const browsedSchema = z.strictObject({
  path: z.string().min(1),
  parent: z.string().nullable(),
  folders: z.array(browsedFolderSchema),
  truncated: z.boolean(),
});

export type Browsed = z.infer<typeof browsedSchema>;
