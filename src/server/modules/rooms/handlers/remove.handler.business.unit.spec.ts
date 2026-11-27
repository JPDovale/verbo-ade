import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { PlansRepository } from '../repositories/plans.repository';
import { RemoveService } from '../services/remove.service';
import { RemoveHandler } from './remove.handler';

function handler(dir: string): RemoveHandler {
  return new RemoveHandler(
    new RemoveService(new PlansRepository(new FsAdapter(dir), new FsAdapter('/'))),
  );
}

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-rooms-remove-business-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function put(dir: string, path: string, text: string): void {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
}

/** Uma pasta de configuração com dois agentes. */
function config(): string {
  const dir = root();
  ['vega', 'sirius'].forEach((slug) =>
    put(
      dir,
      `agents/${slug}/agent.md`,
      '---\nname: Agente\nruntime:\n  provider: claude-code\n  model: sonnet\n  effort: low\n  permissionMode: plan\n---\nTrabalhe.',
    ),
  );
  return dir;
}

/** Uma pasta de configuração com dois agentes e a sala deles. */
function configWithRoom(): string {
  const dir = config();
  put(
    dir,
    'rooms/review/room.md',
    '---\nname: Revisão\nlead: vega\nmembers: [vega, sirius]\nlinks:\n  - { from: vega, to: sirius, kind: call }\n---\nRevisar.',
  );
  return dir;
}

describe('RemoveHandler', () => {
  test('[RMREMH-BUS-U01] removes the room and answers its slug', async () => {
    const dir = configWithRoom();
    expect(await handler(dir).handle({ slug: 'review' })).toStrictEqual({
      ok: true,
      value: { slug: 'review' },
    });
    expect(existsSync(join(dir, 'rooms/review'))).toBe(false);
  });

  test('[RMREMH-BUS-U02] a room that does not exist is not found', async () => {
    expect(await handler(config()).handle({ slug: 'review' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'rooms/review/room.md não existe.' },
    });
  });
});
