import { describe, expect, test } from 'vitest';
import { unixSocket, windowsPipe, type Place } from './socket';

const place: Place = { secret: '/home/ana/.verbo-ade', tmp: '/tmp', uid: 1000 };

describe('windowsPipe', () => {
  test('[SOCKET-BUS-U01] on Windows the socket is a pipe named after the user', () => {
    expect(windowsPipe('ana')).toBe('\\\\.\\pipe\\verbo-ade-ana');
  });
});

describe('unixSocket', () => {
  test('[SOCKET-BUS-U02] on Linux and macOS it is server.sock inside the private folder', () => {
    expect(unixSocket(place)).toBe('/home/ana/.verbo-ade/server.sock');
  });

  test('[SOCKET-BUS-U03] a path of exactly 100 characters still fits in the private folder', () => {
    const secret = `/${'a'.repeat(87)}`;
    expect(unixSocket({ ...place, secret })).toBe(`${secret}/server.sock`);
  });

  test('[SOCKET-BUS-U04] a longer path falls back to the temp folder with the user id', () => {
    expect(unixSocket({ ...place, secret: `/${'a'.repeat(88)}` })).toBe('/tmp/verbo-ade-1000.sock');
  });
});
