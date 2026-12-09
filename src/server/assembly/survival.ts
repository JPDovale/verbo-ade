import { join } from 'node:path';
import type { Job } from '../../shared/kernel/job';
import type { Log, LogLevel } from '../../shared/kernel/log';
import type { Result } from '../../shared/kernel/result';
import type { AppError } from '../../shared/kernel/error';
import type { Env } from '../shared/config/env';
import { ConfiguredAdapter } from '../shared/providers/deadlines/adapters/configured.adapter';
import { RotatingFileAdapter } from '../shared/providers/log/adapters/rotating-file.adapter';
import type { SupervisorProvider } from '../shared/providers/supervisor/supervisor.provider';
import type { MountsProvider } from '../shared/providers/mounts/mounts.provider';
import type { RefreshService } from '../modules/host/services/refresh.service';

/** O prazo máximo de um turno de agente (6 horas); `VERBO_TURN_TIMEOUT_MS` troca. */
const TURN_TIMEOUT_MS = 6 * 60 * 60_000;
/** Quanto um pedido espera num turno sem pessoa (gatilho) antes de ser recusado (10 minutos). */
const UNATTENDED_ASK_MS = 10 * 60_000;
/** Quanto uma ferramenta do app ou a vez na fila de comandos segura o turno (2 horas). */
const LONG_WAIT_MS = 2 * 60 * 60_000;
/** Quanto um comando local do git pode levar antes de ser parado (2 minutos). */
const GIT_TIMEOUT_MS = 120_000;
/** O registro do servidor: arquivos de até 5 MB, e os 5 anteriores guardados. */
const LOG_ROTATION = { maxBytes: 5 * 1024 * 1024, keep: 5 };

/** O processo do servidor, que o index.ts entrega: os eventos dele e a saída. */
type Host = Pick<NodeJS.Process, 'on' | 'once' | 'exit'>;

/** Os prazos do servidor, com o que o ambiente troca (`VERBO_*_MS`). */
export function limitsOf(env: Env) {
  return {
    deadlines: new ConfiguredAdapter({
      turn: env.VERBO_TURN_TIMEOUT_MS ?? TURN_TIMEOUT_MS,
      unattendedAsk: env.VERBO_UNATTENDED_ASK_MS ?? UNATTENDED_ASK_MS,
    }),
    longWait: env.VERBO_LONG_WAIT_MS ?? LONG_WAIT_MS,
    git: { timeoutMs: env.VERBO_GIT_TIMEOUT_MS ?? GIT_TIMEOUT_MS },
  };
}

/** O registro do servidor, em `logs/` da pasta privada; cada linha também sai em `mirror` (o stdout). */
export function serverLog(secret: string, mirror: (line: string) => void): RotatingFileAdapter {
  return new RotatingFileAdapter(join(secret, 'logs'), LOG_ROTATION, mirror);
}

/** Uma linha do registro do servidor (que também sai no stdout, para o serviço do sistema). */
export function note(log: Log, scope: string, message: string, level: LogLevel = 'info'): void {
  log.write({ level, scope, message });
}

/**
 * O servidor sobrevive ao erro que escapou: uma promessa rejeitada sem tratamento ou uma exceção
 * sem `catch` vão para o registro, e o resto (os outros turnos, os sandboxes, o socket) segue no ar.
 */
export function survive(host: Host, log: Log): void {
  host.on('unhandledRejection', (error) => {
    log.write({ level: 'error', scope: 'process', message: 'Promessa rejeitada solta.', error });
  });
  host.on('uncaughtException', (error) => {
    log.write({ level: 'error', scope: 'process', message: 'Exceção sem tratamento.', error });
  });
}

/** Antes de qualquer comando novo: os grupos que uma vida anterior deixou rodando saem. */
export async function reapOrphans(supervisor: SupervisorProvider, log: Log): Promise<void> {
  const reaped = await supervisor.reap();
  if (!reaped.ok) note(log, 'supervisor', reaped.error.message, 'warn');
  if (reaped.ok && reaped.value > 0)
    note(log, 'supervisor', `${String(reaped.value)} órfão(s) colhido(s)`);
}

/** As montagens que reinícios anteriores deixaram mortas em `/tmp` saem (as do AppImage, no Linux). */
export function reapMounts(mounts: MountsProvider | null, log: Log): void {
  const reaped = mounts?.reap();
  if (reaped?.ok === false) note(log, 'mounts', reaped.error.message, 'warn');
  if (reaped?.ok && reaped.value > 0)
    note(log, 'mounts', `${String(reaped.value)} montagem(ns) morta(s) desmontada(s)`);
}

/** O serviço do sistema passa a ter a definição desta versão (vale da próxima subida em diante). */
export function refreshService(refresh: RefreshService | null, log: Log): void {
  const refreshed = refresh?.execute();
  if (refreshed?.ok === false) note(log, 'service', refreshed.error.message, 'warn');
  if (refreshed?.ok && refreshed.value)
    note(log, 'service', 'o serviço do sistema passou a ter a definição desta versão');
}

/** O que cada trabalho de fundo disse ao subir (ou por que não subiu). */
export function reportJobs(
  jobs: readonly Job[],
  started: readonly Result<string, AppError>[],
  log: Log,
): void {
  started.forEach((result, index) => {
    const name = jobs[index]?.name ?? 'job';
    if (result.ok) note(log, name, result.value);
    else note(log, name, result.error.message, 'error');
  });
}

/** Para nos sinais do sistema; uma parada que falha no meio ainda sai (o serviço sobe de novo). */
export function leaveOnSignals(host: Host, stop: () => Promise<void>, log: Log): void {
  const leave = (): void =>
    void stop().catch((error: unknown) => {
      log.write({ level: 'error', scope: 'server', message: 'A parada falhou.', error });
      host.exit(1);
    });
  host.once('SIGTERM', leave);
  host.once('SIGINT', leave);
}
