import { randomUUID } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { DesktopProvider } from '../desktop.provider';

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

/** O app e a máquina em que ele roda. */
export interface Shortcut {
  /**
   * O comando que abre o app: o AppImage de onde ele roda ou, em desenvolvimento, o executável do
   * Electron e a pasta do projeto.
   */
  readonly command: readonly [string, ...string[]];
  /** A pasta de dados do usuário (`XDG_DATA_HOME`, ou `~/.local/share`). */
  readonly data: string;
  /** O nome do atalho, sem `.desktop`: o mesmo que a janela informa ao sistema. */
  readonly id: string;
  /** O nome do app no menu. */
  readonly name: string;
  readonly comment: string;
  /** O ícone do app (um PNG). */
  readonly icon: string;
  /**
   * Fora do menu (`NoDisplay`): um integrador de AppImages (Gear Lever, AppImageLauncher) já pôs o app
   * no menu com o atalho dele. O nosso fica, escondido: é o nome que a janela informa ao sistema, e é
   * por ele que a barra de tarefas acha o ícone.
   */
  readonly hidden?: boolean;
}

/** Um caminho no `Exec` de um atalho: entre aspas, com o que o formato manda escapar. */
function quoted(path: string): string {
  return `"${path.replaceAll(/["`$\\]/g, (char) => `\\${char}`)}"`;
}

/**
 * O atalho do app no Linux (nem um AppImage nem o app em desenvolvimento se instalam: sem atalho, o
 * sistema não sabe de quem é a janela e mostra um ícone genérico na barra). O atalho fica em
 * `<dados>/applications/<id>.desktop` e o ícone em `<dados>/icons`; os dois são refeitos quando o
 * comando que abre o app muda. Apagado o executável, o `TryExec` tira o atalho do menu.
 */
export class LinuxXdgAdapter extends DesktopProvider {
  constructor(private readonly shortcut: Shortcut) {
    super();
  }

  private entry(icon: string): string {
    const { command } = this.shortcut;
    return [
      '[Desktop Entry]',
      'Type=Application',
      `Name=${this.shortcut.name}`,
      `Comment=${this.shortcut.comment}`,
      `Exec=${command.map((part) => quoted(part)).join(' ')} %U`,
      `TryExec=${command[0]}`,
      `Icon=${icon}`,
      'Terminal=false',
      'Categories=Development;',
      `StartupWMClass=${this.shortcut.id}`,
      ...(this.shortcut.hidden === true ? ['NoDisplay=true'] : []),
      '',
    ].join('\n');
  }

  override register(): Result<boolean, AppError> {
    const { data, id } = this.shortcut;
    const icon = join(data, 'icons', 'hicolor', '512x512', 'apps', `${id}.png`);
    const file = join(data, 'applications', `${id}.desktop`);
    const entry = this.entry(icon);
    try {
      mkdirSync(dirname(icon), { recursive: true });
      copyFileSync(this.shortcut.icon, icon);
      if (existsSync(file) && readFileSync(file, 'utf8') === entry) return ok(true);
      mkdirSync(dirname(file), { recursive: true });
      replaceFile(file, entry, 0o755);
      return ok(true);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return fail({ code: 'shortcut-failed', message });
    }
  }
}
