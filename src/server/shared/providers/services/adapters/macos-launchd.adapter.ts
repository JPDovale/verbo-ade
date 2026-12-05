import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { Command } from '../../../../../shared/schemas/host.schema';
import { ServicesProvider } from '../services.provider';

/**
 * Troca o arquivo inteiro de uma vez: grava um temporário novo ao lado (`wx`), forçado ao disco, e
 * renomeia por cima. Quem lê vê o antigo ou o novo, nunca a metade.
 */
function replaceFile(file: string, text: string, mode?: number): void {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, text, {
      flag: 'wx',
      flush: true,
      ...(mode === undefined ? {} : { mode }),
    });
    renameSync(temporary, file);
  } finally {
    rmSync(temporary, { force: true });
  }
}

const AGENT = 'com.jpdovale.verbo.server';

/** A máquina: a pasta do usuário, o id dele e como rodar um comando. */
export interface LaunchdHost {
  readonly home: string;
  readonly uid: number;
  /** Roda o programa e devolve a saída (lança quando ele falha). */
  readonly run?: (file: string, args: readonly string[]) => string;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** O LaunchAgent do macOS: sobe no login e volta sempre que o servidor sai. */
function launchAgent(command: Command): string {
  const args = [command.exec, ...command.args].map(
    (arg) => `    <string>${escapeXml(arg)}</string>`,
  );
  const env = Object.entries(command.env).map(
    ([key, value]) => `    <key>${escapeXml(key)}</key>\n    <string>${escapeXml(value)}</string>`,
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    '<dict>',
    `  <key>Label</key>\n  <string>${AGENT}</string>`,
    '  <key>ProgramArguments</key>',
    '  <array>',
    ...args,
    '  </array>',
    '  <key>EnvironmentVariables</key>',
    '  <dict>',
    ...env,
    '  </dict>',
    '  <key>RunAtLoad</key>\n  <true/>',
    '  <key>KeepAlive</key>\n  <true/>',
    '</dict>',
    '</plist>',
    '',
  ].join('\n');
}

/** O serviço do macOS: um LaunchAgent do usuário, carregado com o `launchctl`. */
export class MacosLaunchdAdapter extends ServicesProvider {
  private readonly run: (file: string, args: readonly string[]) => string;

  constructor(private readonly host: LaunchdHost) {
    super();
    this.run = host.run ?? ((file, args) => execFileSync(file, args, { encoding: 'utf8' }));
  }

  private agentFile(): string {
    return join(this.host.home, 'Library', 'LaunchAgents', `${AGENT}.plist`);
  }

  private domain(): string {
    return `gui/${String(this.host.uid)}`;
  }

  override install(command: Command): Result<string, AppError> {
    return this.attempt(() => {
      const file = this.agentFile();
      mkdirSync(dirname(file), { recursive: true });
      replaceFile(file, launchAgent(command));
      try {
        this.run('launchctl', ['bootout', `${this.domain()}/${AGENT}`]);
      } catch {
        // Ainda não estava carregado.
      }
      this.run('launchctl', ['bootstrap', this.domain(), file]);
      return file;
    });
  }

  override uninstall(): Result<string, AppError> {
    return this.attempt(() => {
      this.run('launchctl', ['bootout', `${this.domain()}/${AGENT}`]);
      rmSync(this.agentFile(), { force: true });
      return this.agentFile();
    });
  }

  override installed(): Result<boolean, AppError> {
    return ok(existsSync(this.agentFile()));
  }

  /** O que a ação devolve, ou a falha dela como `service-failed`. */
  private attempt(action: () => string): Result<string, AppError> {
    try {
      return ok(action());
    } catch (error) {
      return fail({
        code: 'service-failed',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
