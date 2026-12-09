import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { LinuxXdgAdapter, type Shortcut } from './linux-xdg.adapter';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

/** Uma máquina de mentira: a pasta de dados do usuário e o ícone que vem com o app. */
function machine(change: Partial<Shortcut> = {}): Shortcut {
  const root = mkdtempSync(join(tmpdir(), 'verbo-desktop-'));
  roots.push(root);
  writeFileSync(join(root, 'icon.png'), 'PNG-1');
  return {
    command: ['/home/x/Apps/verbo-ade-x86_64.AppImage'],
    data: join(root, 'share'),
    id: 'verbo-ade',
    name: 'Verbo ADE',
    comment: 'ADE',
    icon: join(root, 'icon.png'),
    ...change,
  };
}

function entryFile(shortcut: Shortcut): string {
  return join(shortcut.data, 'applications', 'verbo-ade.desktop');
}

function iconFile(shortcut: Shortcut): string {
  return join(shortcut.data, 'icons', 'hicolor', '512x512', 'apps', 'verbo-ade.png');
}

describe('LinuxXdgAdapter', () => {
  test('[LINUXX-BUS-U01] an AppImage gets its shortcut, pointing at the AppImage and at the icon', () => {
    const shortcut = machine();
    expect(new LinuxXdgAdapter(shortcut).register()).toStrictEqual({ ok: true, value: true });
    expect(readFileSync(entryFile(shortcut), 'utf8')).toBe(
      [
        '[Desktop Entry]',
        'Type=Application',
        'Name=Verbo ADE',
        'Comment=ADE',
        'Exec="/home/x/Apps/verbo-ade-x86_64.AppImage" %U',
        'TryExec=/home/x/Apps/verbo-ade-x86_64.AppImage',
        `Icon=${iconFile(shortcut)}`,
        'Terminal=false',
        'Categories=Development;',
        'StartupWMClass=verbo-ade',
        '',
      ].join('\n'),
    );
    expect(readFileSync(iconFile(shortcut), 'utf8')).toBe('PNG-1');
  });

  test('[LINUXX-BUS-U07] integrated by another tool, the shortcut stays out of the menu', () => {
    const shortcut = machine({ hidden: true });
    expect(new LinuxXdgAdapter(shortcut).register()).toStrictEqual({ ok: true, value: true });
    expect(readFileSync(entryFile(shortcut), 'utf8')).toBe(
      [
        '[Desktop Entry]',
        'Type=Application',
        'Name=Verbo ADE',
        'Comment=ADE',
        'Exec="/home/x/Apps/verbo-ade-x86_64.AppImage" %U',
        'TryExec=/home/x/Apps/verbo-ade-x86_64.AppImage',
        `Icon=${iconFile(shortcut)}`,
        'Terminal=false',
        'Categories=Development;',
        'StartupWMClass=verbo-ade',
        'NoDisplay=true',
        '',
      ].join('\n'),
    );
  });

  test('[LINUXX-BUS-U03] in development the shortcut opens the executable with the folder of the app', () => {
    const shortcut = machine({
      command: ['/opt/electron/electron', '/home/x/Meus Projetos/verbo'],
    });
    expect(new LinuxXdgAdapter(shortcut).register()).toStrictEqual({ ok: true, value: true });
    expect(readFileSync(entryFile(shortcut), 'utf8').split('\n').slice(4, 6)).toStrictEqual([
      'Exec="/opt/electron/electron" "/home/x/Meus Projetos/verbo" %U',
      'TryExec=/opt/electron/electron',
    ]);
  });

  test('[LINUXX-BUS-U04] a shortcut that is already right is left as it is', () => {
    const shortcut = machine();
    const adapter = new LinuxXdgAdapter(shortcut);
    adapter.register();
    const written = statSync(entryFile(shortcut)).mtimeMs;
    writeFileSync(shortcut.icon, 'PNG-2');
    expect(adapter.register()).toStrictEqual({ ok: true, value: true });
    expect(statSync(entryFile(shortcut)).mtimeMs).toBe(written);
    expect(readFileSync(iconFile(shortcut), 'utf8')).toBe('PNG-2');
  });

  test('[LINUXX-BUS-U05] an AppImage that moved gets the shortcut rewritten, with the path escaped', () => {
    const shortcut = machine();
    new LinuxXdgAdapter(shortcut).register();
    const moved: Shortcut = { ...shortcut, command: ['/home/x/Meus "Apps"/verbo $1.AppImage'] };
    expect(new LinuxXdgAdapter(moved).register()).toStrictEqual({ ok: true, value: true });
    const lines = readFileSync(entryFile(shortcut), 'utf8').split('\n');
    expect(lines[4]).toBe('Exec="/home/x/Meus \\"Apps\\"/verbo \\$1.AppImage" %U');
    expect(lines[5]).toBe('TryExec=/home/x/Meus "Apps"/verbo $1.AppImage');
  });

  test('[LINUXX-BUS-U06] without the icon of the app it fails, and no shortcut is left behind', () => {
    const shortcut = machine();
    rmSync(shortcut.icon);
    expect(new LinuxXdgAdapter(shortcut).register()).toStrictEqual({
      ok: false,
      error: {
        code: 'shortcut-failed',
        message: `ENOENT: no such file or directory, copyfile '${shortcut.icon}' -> '${iconFile(shortcut)}'`,
      },
    });
    expect(existsSync(entryFile(shortcut))).toBe(false);
  });
});
