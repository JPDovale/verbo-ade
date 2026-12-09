import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { Command } from '../../../../../shared/schemas/host.schema';
import { ServicesProvider } from '../services.provider';

const AGENT = 'com.jpdovale.verbo.server';

/** Onde o arquivo é gravado: o caminho (relativo à pasta deles) e o texto, trocado inteiro de uma vez. */
interface TextFiles {
  writeText(path: string, text: string): Result<string, AppError>;
}

/** A máquina: a pasta do usuário, o id dele e como rodar um comando. */
export interface LaunchdHost {
  readonly home: string;
  readonly uid: number;
  /** Os arquivos da pasta do usuário: o LaunchAgent é gravado por eles, trocado inteiro de uma vez. */
  readonly files: TextFiles;
  /** Roda o programa até o fim e devolve a saída (lança quando ele falha); a montagem dá um com prazo. */
  readonly run: (file: string, args: readonly string[]) => string;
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
    this.run = host.run;
  }

  private agentFile(): string {
    return join(this.host.home, 'Library', 'LaunchAgents', `${AGENT}.plist`);
  }

  private domain(): string {
    return `gui/${String(this.host.uid)}`;
  }

  override install(command: Command): Result<string, AppError> {
    const written = this.host.files.writeText(
      join('Library', 'LaunchAgents', `${AGENT}.plist`),
      launchAgent(command),
    );
    if (!written.ok) return fail({ code: 'service-failed', message: written.error.message });
    return this.attempt(() => {
      const file = this.agentFile();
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

  /** O LaunchAgent regravado vale do próximo login em diante (o `launchd` guarda o carregado). */
  override refresh(command: Command): Result<boolean, AppError> {
    const agent = launchAgent(command);
    const file = this.agentFile();
    const current = this.attempt(() => (existsSync(file) ? readFileSync(file, 'utf8') : agent));
    if (!current.ok) return current;
    const first = `<array>\n    <string>${escapeXml(command.exec)}</string>`;
    if (current.value === agent || !current.value.includes(first)) return ok(false);
    const written = this.host.files.writeText(
      join('Library', 'LaunchAgents', `${AGENT}.plist`),
      agent,
    );
    return written.ok ? ok(true) : fail({ code: 'service-failed', message: written.error.message });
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
