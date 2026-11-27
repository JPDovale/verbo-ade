import { describe, expect, test } from 'vitest';
import { placeOf, verboFolderOf } from './place';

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
