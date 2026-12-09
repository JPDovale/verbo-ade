import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { LinuxFuseAdapter, type FuseHost } from './linux-fuse.adapter';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

/** Uma pasta de montagem de mentira, numa pasta temporária. */
function folder(name: string): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-mounts-'));
  roots.push(root);
  const path = join(root, name);
  mkdirSync(path);
  return path;
}

/** Uma linha do mountinfo com o ponto de montagem e o tipo dados. */
function line(path: string, type: string): string {
  return `812 30 0:91 / ${path} ro,nosuid,nodev,relatime - ${type} verbo_ade.appimage ro,user_id=1000`;
}

/** Uma máquina com as montagens dadas, as mortas dadas e os comandos que falham, anotando cada um. */
function machine(
  lines: readonly string[],
  dead: readonly string[],
  failing: readonly string[] = [],
): { host: FuseHost; calls: string[] } {
  const calls: string[] = [];
  const run = (file: string, args: readonly string[]): string => {
    calls.push([file, ...args].join(' '));
    failing
      .filter((item) => item === file)
      .forEach(() => {
        throw new Error(`${file} falhou`);
      });
    return '';
  };
  return {
    host: {
      type: 'fuse.verbo_ade.appimage',
      mountinfo: () => lines.join('\n'),
      alive: (path) => !dead.includes(path),
      run,
    },
    calls,
  };
}

describe('LinuxFuseAdapter', () => {
  test('[LINUXF-BUS-U01] the dead mounts of this AppImage are unmounted and their folders removed', () => {
    const dead = folder('.mount_verbo_dead');
    const live = folder('.mount_verbo_live');
    const other = folder('.mount_other_dead');
    const { host, calls } = machine(
      [
        line(dead, 'fuse.verbo_ade.appimage'),
        line(live, 'fuse.verbo_ade.appimage'),
        line(other, 'fuse.other.appimage'),
        '25 1 8:2 / / rw,relatime - ext4 /dev/sda2 rw',
      ],
      [dead, other],
    );
    expect(new LinuxFuseAdapter(host).reap()).toStrictEqual({ ok: true, value: 1 });
    expect(calls).toStrictEqual([`fusermount -u -z ${dead}`]);
    expect(existsSync(dead)).toBe(false);
    expect(existsSync(live)).toBe(true);
    expect(existsSync(other)).toBe(true);
  });

  test('[LINUXF-BUS-U02] a mount point with a space comes unescaped from the mountinfo', () => {
    const dead = folder('.mount_verbo a');
    const { host, calls } = machine(
      [line(dead.replace(' ', '\\040'), 'fuse.verbo_ade.appimage')],
      [dead],
    );
    expect(new LinuxFuseAdapter(host).reap()).toStrictEqual({ ok: true, value: 1 });
    expect(calls).toStrictEqual([`fusermount -u -z ${dead}`]);
  });

  test('[LINUXF-BUS-U03] without the FUSE 2 unmounter the FUSE 3 one is used; without both the mount stays', () => {
    const dead = folder('.mount_verbo_dead');
    const fuse3 = machine([line(dead, 'fuse.verbo_ade.appimage')], [dead], ['fusermount']);
    expect(new LinuxFuseAdapter(fuse3.host).reap()).toStrictEqual({ ok: true, value: 1 });
    expect(fuse3.calls).toStrictEqual([`fusermount -u -z ${dead}`, `fusermount3 -u -z ${dead}`]);
    const kept = folder('.mount_verbo_kept');
    const none = machine(
      [line(kept, 'fuse.verbo_ade.appimage')],
      [kept],
      ['fusermount', 'fusermount3'],
    );
    expect(new LinuxFuseAdapter(none.host).reap()).toStrictEqual({ ok: true, value: 0 });
    expect(existsSync(kept)).toBe(true);
  });

  test('[LINUXF-BUS-U04] a mountinfo that cannot be read is mounts-failed', () => {
    const { host } = machine([], []);
    const broken: FuseHost = {
      ...host,
      mountinfo: () => {
        throw new Error('sem /proc');
      },
    };
    expect(new LinuxFuseAdapter(broken).reap()).toStrictEqual({
      ok: false,
      error: { code: 'mounts-failed', message: 'sem /proc' },
    });
  });
});
