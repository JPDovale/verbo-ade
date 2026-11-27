import { describe, expect, test } from 'vitest';
import { localSocket, type Place } from './socket';

const linux: Place = {
  platform: 'linux',
  secret: '/home/ana/.verbo-ade',
  tmp: '/tmp',
  user: 'ana',
  uid: 1000,
};

describe('localSocket', () => {
  test('[SOCKET-BUS-U01] on Windows the socket is a pipe named after the user', () => {
    expect(localSocket({ ...linux, platform: 'win32' })).toBe('\\\\.\\pipe\\verbo-ade-ana');
  });

  test('[SOCKET-BUS-U02] elsewhere it is server.sock inside the private folder', () => {
    expect(localSocket(linux)).toBe('/home/ana/.verbo-ade/server.sock');
    expect(localSocket({ ...linux, platform: 'darwin' })).toBe('/home/ana/.verbo-ade/server.sock');
  });

  test('[SOCKET-BUS-U03] a path of exactly 100 characters still fits in the private folder', () => {
    const secret = `/${'a'.repeat(87)}`;
    expect(localSocket({ ...linux, secret })).toBe(`${secret}/server.sock`);
  });

  test('[SOCKET-BUS-U04] a longer path falls back to the temp folder with the user id', () => {
    expect(localSocket({ ...linux, secret: `/${'a'.repeat(88)}` })).toBe(
      '/tmp/verbo-ade-1000.sock',
    );
  });
});
