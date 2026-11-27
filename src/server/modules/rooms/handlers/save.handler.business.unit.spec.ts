import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Room } from '../../../../shared/schemas/room.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { PlansRepository } from '../repositories/plans.repository';
import { SaveService } from '../services/save.service';
import { SaveHandler } from './save.handler';

function handler(dir: string): SaveHandler {
  return new SaveHandler(
    new SaveService(
      new PlansRepository(new FsAdapter(dir), new FsAdapter('/')),
      new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/')),
    ),
  );
}

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-rooms-save-business-'));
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

const room: Room = {
  name: 'Revisão',
  description: '',
  lead: 'vega',
  members: ['vega', 'sirius'],
  links: [{ from: 'vega', to: 'sirius', kind: 'call' }],
  slug: 'review',
  brief: 'Revisar.',
};

describe('SaveHandler', () => {
  test('[RMSAVH-BUS-U01] writes the room and answers it', async () => {
    const dir = config();
    expect(await handler(dir).handle(room)).toStrictEqual({ ok: true, value: room });
    expect(existsSync(join(dir, 'rooms/review/room.md'))).toBe(true);
  });

  test('[RMSAVH-BUS-U02] a room with an agent that does not exist is refused, and nothing is written', async () => {
    const dir = config();
    expect(
      await handler(dir).handle({ ...room, members: ['vega', 'rigel'], links: [] }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-room', message: 'o agente rigel não existe.' },
    });
    expect(existsSync(join(dir, 'rooms'))).toBe(false);
  });
});
