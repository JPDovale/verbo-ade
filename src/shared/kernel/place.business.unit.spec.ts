import { describe, expect, test } from 'vitest';
import { diskPathIn, placeOf, verboFolderOf } from './place';

describe('verboFolderOf', () => {
  test('[PLACE-BUS-U01] a Unix path becomes relative to the disk root, with .verbo at the end', () => {
    expect(verboFolderOf('/home/ana/projeto')).toBe('home/ana/projeto/.verbo');
  });

  test('[PLACE-BUS-U02] a Windows path drops the drive and turns the backslashes into slashes', () => {
    expect(verboFolderOf('C:\\Users\\ana\\projeto')).toBe('Users/ana/projeto/.verbo');
  });

  test('[PLACE-BUS-U03] the trailing slashes are dropped', () => {
    expect(verboFolderOf('/home/ana/projeto//')).toBe('home/ana/projeto/.verbo');
  });

  test('[PLACE-BUS-U04] a project at the disk root keeps .verbo at the root', () => {
    expect(verboFolderOf('/')).toBe('.verbo');
  });
});

describe('placeOf', () => {
  test('[PLACE-BUS-U05] without a project, the place is the config folder, with nothing before the paths', () => {
    expect(placeOf()).toStrictEqual({ disk: false, base: '', scope: 'config', shown: '' });
  });

  test('[PLACE-BUS-U06] a project is read from the disk, under its .verbo, and shown from its root', () => {
    expect(placeOf('/home/ana/projeto')).toStrictEqual({
      disk: true,
      base: 'home/ana/projeto/.verbo/',
      scope: 'project',
      shown: '.verbo/',
    });
  });
});

describe('diskPathIn', () => {
  test('[PLACE-BUS-U07] a Unix folder loses the leading slash', () => {
    expect(diskPathIn('/home/ana/projeto', 'a.md')).toBe('home/ana/projeto/a.md');
  });

  test('[PLACE-BUS-U08] a Windows folder loses the drive and turns the backslashes into slashes', () => {
    expect(diskPathIn('C:\\Users\\ana\\projeto', 'a.md')).toBe('Users/ana/projeto/a.md');
  });

  test('[PLACE-BUS-U09] a Windows folder with forward slashes and a lowercase drive also loses the drive', () => {
    expect(diskPathIn('d:/Users/ana/projeto', 'a.md')).toBe('Users/ana/projeto/a.md');
  });

  test('[PLACE-BUS-U10] the repeated leading slashes and the trailing slashes of the folder are dropped', () => {
    expect(diskPathIn('//home/ana/projeto//', 'a.md')).toBe('home/ana/projeto/a.md');
  });

  test('[PLACE-BUS-U11] the disk root adds nothing before the path, on Unix and on Windows', () => {
    expect([
      diskPathIn('/', 'a.md'),
      diskPathIn('C:\\', 'a.md'),
      diskPathIn('C:/', 'a.md'),
    ]).toStrictEqual(['a.md', 'a.md', 'a.md']);
  });

  test('[PLACE-BUS-U12] joins a Unix folder and a path inside it', () => {
    expect(diskPathIn('/home/ana/projeto', 'src/app.ts')).toBe('home/ana/projeto/src/app.ts');
  });

  test('[PLACE-BUS-U13] joins a Windows folder and a Windows path inside it, with slashes', () => {
    expect(diskPathIn('C:\\Users\\ana\\projeto\\', 'src\\app.ts')).toBe(
      'Users/ana/projeto/src/app.ts',
    );
  });

  test('[PLACE-BUS-U14] the leading slashes of the inside path are dropped', () => {
    expect(diskPathIn('/home/ana', '//notas/hoje.md')).toBe('home/ana/notas/hoje.md');
  });

  test('[PLACE-BUS-U15] inside the disk root, the path is the inside path alone', () => {
    expect([diskPathIn('/', 'etc/hosts'), diskPathIn('C:\\', '\\Windows')]).toStrictEqual([
      'etc/hosts',
      'Windows',
    ]);
  });
});
