import { readFileSync, statSync } from 'node:fs';
import { hostname } from 'node:os';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { Command } from '../../../../../shared/schemas/host.schema';
import { LifecycleProvider, type Identity } from '../lifecycle.provider';

/** O código de saída que pede ao serviço do sistema para subir o servidor de novo. */
const RESTART_CODE = 75;
/** O tempo para a resposta do `host:restart` sair antes de o processo acabar. */
const RESTART_DELAY_MS = 300;

/** Onde e como o servidor está rodando (a montagem tira isso do processo e do ambiente). */
export interface Runtime {
  /** O executável: o Node, ou o binário do Electron em modo Node. */
  readonly execPath: string;
  /** O script do servidor (`out/main/server.js`). */
  readonly script: string;
  /** O `package.json` do app, de onde sai a versão. */
  readonly packageFile: string;
  /** Rodando no binário do Electron (`ELECTRON_RUN_AS_NODE`). */
  readonly electron: boolean;
  /** O AppImage de onde o app roda (o caminho do script muda a cada montagem). */
  readonly appImage: string | undefined;
  /** O ambiente que o serviço do sistema precisa repassar (a pasta privada, por exemplo). */
  readonly env: Readonly<Record<string, string>>;
}

/**
 * Dentro de um AppImage o script mora numa montagem temporária: o serviço chama o AppImage em modo
 * Node e o script é achado a partir do binário montado.
 */
const APPIMAGE_BOOT = [
  "const p=require('node:path');",
  "import(require('node:url').pathToFileURL(p.join(p.dirname(process.execPath),'resources','app.asar','out','main','server.js')).href)",
].join('');

/** O processo do Node: `process`, `os.hostname` e o `package.json` do app. */
export class NodeProcessAdapter extends LifecycleProvider {
  constructor(
    private readonly runtime: Runtime,
    private readonly exit: (code: number) => void = (code) => process.exit(code),
  ) {
    super();
  }

  /** A identidade de quando o processo subiu: o código no disco pode mudar (uma atualização). */
  private known: Identity | undefined;

  override identity(): Result<Identity, AppError> {
    if (this.known) return ok(this.known);
    try {
      const manifest: unknown = JSON.parse(readFileSync(this.runtime.packageFile, 'utf8'));
      const version =
        typeof manifest === 'object' && manifest !== null && 'version' in manifest
          ? String(manifest.version)
          : '0.0.0';
      const script = statSync(this.runtime.script);
      const build = `${version}-${String(script.size)}-${String(Math.trunc(script.mtimeMs))}`;
      this.known = { version, build, hostname: hostname() };
      return ok(this.known);
    } catch (error) {
      return fail({ code: 'identity-failed', message: String(error) });
    }
  }

  override command(): Result<Command, AppError> {
    const electron = this.runtime.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {};
    const env = { ...this.runtime.env, ...electron };
    if (this.runtime.appImage)
      return ok({ exec: this.runtime.appImage, args: ['-e', APPIMAGE_BOOT, 'serve'], env });
    return ok({ exec: this.runtime.execPath, args: [this.runtime.script, 'serve'], env });
  }

  override restart(): Result<boolean, AppError> {
    setTimeout(() => this.exit(RESTART_CODE), RESTART_DELAY_MS);
    return ok(true);
  }
}
