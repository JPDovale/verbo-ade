import { describe, expect, test } from 'vitest';
import { remoteKey, remoteName } from './remote';

describe('remoteKey', () => {
  test('[REMOTE-BUS-U01] the same repository by ssh, by https, with or without .git and the trailing slash is one key', () => {
    expect(
      [
        'git@github.com:ana/loja.git',
        'https://github.com/ana/loja',
        'https://ana@GitHub.com/ana/loja.git/',
        'ssh://git@github.com:22/ana/loja',
        ' git@github.com:ana/loja ',
      ].map(remoteKey),
    ).toStrictEqual([
      'github.com/ana/loja',
      'github.com/ana/loja',
      'github.com/ana/loja',
      'github.com/ana/loja',
      'github.com/ana/loja',
    ]);
  });

  test('[REMOTE-BUS-U02] a local origin (a path) stays as it is, and the name is the last part', () => {
    expect(remoteKey('/srv/git/loja.git')).toBe('/srv/git/loja');
    expect(remoteName('git@gitlab.com:time/apps/api.git')).toBe('api');
    expect(remoteName('/srv/git/loja.git')).toBe('loja');
  });
});
