import { describe, expect, test } from 'vitest';
import { relocate } from './relocate';

const MOVES = { 5432: 20005, 4317: 20007, 3333: 20003, 6379: 20009 } as const;

describe('relocate', () => {
  test('[RELOCA-BUS-U01] the usual ports in addresses become the ports of the sandbox, on every known host', () => {
    expect(
      relocate(
        [
          'postgres://app:app@localhost:5432/app',
          'http://127.0.0.1:4317/v1',
          'bind 0.0.0.0:3333',
          'http://host.docker.internal:4317',
          'http://host.containers.internal:5432',
          'http://[::1]:6379',
          'http://[::]:6379',
        ].join('\n'),
        MOVES,
      ),
    ).toBe(
      [
        'postgres://app:app@localhost:20005/app',
        'http://127.0.0.1:20007/v1',
        'bind 0.0.0.0:20003',
        'http://host.docker.internal:20007',
        'http://host.containers.internal:20005',
        'http://[::1]:20009',
        'http://[::]:20009',
      ].join('\n'),
    );
  });

  test('[RELOCA-BUS-U02] the fallback of a variable is moved, with or without the colon', () => {
    expect(relocate('${GRPC_PORT:-4317} ${DB_PORT-5432} ${OTHER:-8080}', MOVES)).toBe(
      '${GRPC_PORT:-20007} ${DB_PORT-20005} ${OTHER:-8080}',
    );
  });

  test('[RELOCA-BUS-U03] the port lines of a .env are moved, with export, quotes and colons', () => {
    expect(
      relocate(
        'PORT=3333\nexport REDIS_PORT="6379"\nDB_PORT: 5432\n  API_PORT=\'4317\'  \nTIMEOUT=5432\n',
        MOVES,
      ),
    ).toBe(
      'PORT=20003\nexport REDIS_PORT="20009"\nDB_PORT: 20005\n  API_PORT=\'20007\'  \nTIMEOUT=5432\n',
    );
  });

  test('[RELOCA-BUS-U04] a loose number, another host and a port without a move stay as they are', () => {
    expect(
      relocate('retries 5432\nhttp://db:5432\nhttp://localhost:8080\nlocalhost:54321', MOVES),
    ).toBe('retries 5432\nhttp://db:5432\nhttp://localhost:8080\nlocalhost:54321');
  });

  test('[RELOCA-BUS-U05] without moves the text is the same', () => {
    expect(relocate('PORT=3333\nhttp://localhost:5432', {})).toBe(
      'PORT=3333\nhttp://localhost:5432',
    );
  });
});
