import { homedir } from 'node:os';
import { join, parse } from 'node:path';
import type { Handler } from '../../shared/kernel/handler';
import type { Job } from '../../shared/kernel/job';
import { inheritedEnv, isHeadless, type Env } from '../shared/config/env';
import { SystemAdapter } from '../shared/providers/clock/adapters/system.adapter';
import { FsAdapter } from '../shared/providers/documents/adapters/fs.adapter';
import { ContextAdapter } from '../shared/providers/home/adapters/context.adapter';
import { ExecFileAdapter } from '../shared/providers/git/adapters/exec-file.adapter';
import { NodeProcessAdapter } from '../shared/providers/lifecycle/adapters/node-process.adapter';
import { SealedFileAdapter } from '../shared/providers/secrets/adapters/sealed-file.adapter';
import { WebsocketAdapter } from '../shared/providers/transport/adapters/websocket.adapter';
import { folders } from './places';
import { limitsOf, serverLog } from './survival';

/**
 * A fundação do servidor: as pastas e os adapters que todos os módulos dividem (o disco, o git, o
 * relógio, o cofre, o registro e o socket dos clientes). Nenhum repository nasce aqui: cada um nasce
 * na fábrica do módulo dele.
 */
export function foundations(env: Env, say: (line: string) => void) {
  const { config, secret, socket } = folders(env);
  const log = serverLog(secret, say);
  const limits = limitsOf(env);
  return {
    log,
    limits,
    config,
    secret,
    socket,
    /** A pasta de configuração (`~/.verbo-ade`): os agentes, as salas, os chats e a fila de testes. */
    configFiles: new FsAdapter(config),
    /** A pasta privada, fora do git. */
    documents: new FsAdapter(secret),
    secrets: new SealedFileAdapter(join(secret, 'secrets'), join(secret, 'vault.key')),
    lifecycle: new NodeProcessAdapter({
      execPath: process.execPath,
      script: join(import.meta.dirname, 'server.js'),
      packageFile: join(import.meta.dirname, '..', '..', 'package.json'),
      electron: env.ELECTRON_RUN_AS_NODE !== undefined,
      appImage: env.APPIMAGE,
      headless: isHeadless(env),
      home: env.VERBO_SERVER_HOME,
      env: { VERBO_PRIVATE_DIR: secret, VERBO_CONFIG_DIR: config },
    }),
    clock: new SystemAdapter(),
    /** O disco inteiro, a partir da raiz: as `.verbo` dos projetos (e as imagens que o chat lê). */
    disk: new FsAdapter(parse(homedir()).root),
    /** Onde fica a estrutura de um projeto que é uma das pastas de um contexto: no principal dele. */
    home: new ContextAdapter(secret),
    git: new ExecFileAdapter(inheritedEnv(), limits.git),
    /** O socket dos clientes, criado já aqui: os repositórios avisam por ele o que muda. */
    transport: new WebsocketAdapter(log),
  };
}

export type Base = ReturnType<typeof foundations>;

/**
 * O que a fábrica de um módulo devolve: as operações que ele atende, os trabalhos que sobem e param
 * com o servidor e o que ele expõe aos módulos que dependem dele.
 */
export interface Assembled<Exports> {
  readonly handlers: readonly Handler[];
  readonly jobs: readonly Job[];
  readonly exports: Exports;
}
