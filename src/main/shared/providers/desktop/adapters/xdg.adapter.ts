import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { DesktopProvider } from '../desktop.provider';

/** O app e a máquina em que ele roda. */
export interface Shortcut {
  readonly platform: string;
  /** O AppImage de onde o app roda (`APPIMAGE`); sem ele não há atalho a criar. */
  readonly appImage: string | undefined;
  /** A pasta de dados do usuário (`XDG_DATA_HOME`, ou `~/.local/share`). */
  readonly data: string;
  /** O nome do atalho, sem `.desktop`: o mesmo que a janela informa ao sistema. */
  readonly id: string;
  /** O nome do app no menu. */
  readonly name: string;
  readonly comment: string;
  /** O ícone do app (um PNG). */
  readonly icon: string;
}

/** Um caminho no `Exec` de um atalho: entre aspas, com o que o formato manda escapar. */
function quoted(path: string): string {
  return `"${path.replaceAll(/["`$\\]/g, (char) => `\\${char}`)}"`;
}

/**
 * O atalho de um AppImage no Linux (um AppImage não se instala: sem atalho, o sistema não sabe de
 * quem é a janela e mostra um ícone genérico na barra). O atalho fica em
 * `<dados>/applications/<id>.desktop` e o ícone em `<dados>/icons`; os dois são refeitos quando o
 * AppImage muda de lugar. Apagado o AppImage, o `TryExec` tira o atalho do menu.
 */
export class XdgAdapter extends DesktopProvider {
  constructor(private readonly shortcut: Shortcut) {
    super();
  }

  private entry(appImage: string, icon: string): string {
    return [
      '[Desktop Entry]',
      'Type=Application',
      `Name=${this.shortcut.name}`,
      `Comment=${this.shortcut.comment}`,
      `Exec=${quoted(appImage)} %U`,
      `TryExec=${appImage}`,
      `Icon=${icon}`,
      'Terminal=false',
      'Categories=Development;',
      `StartupWMClass=${this.shortcut.id}`,
      '',
    ].join('\n');
  }

  override register(): Result<boolean, AppError> {
    const { platform, appImage, data, id } = this.shortcut;
    if (platform !== 'linux' || appImage === undefined) return ok(false);
    const icon = join(data, 'icons', 'hicolor', '512x512', 'apps', `${id}.png`);
    const file = join(data, 'applications', `${id}.desktop`);
    const entry = this.entry(appImage, icon);
    try {
      mkdirSync(dirname(icon), { recursive: true });
      copyFileSync(this.shortcut.icon, icon);
      if (existsSync(file) && readFileSync(file, 'utf8') === entry) return ok(true);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, entry, { mode: 0o755 });
      return ok(true);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return fail({ code: 'shortcut-failed', message });
    }
  }
}
