import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { PlansRepository } from '../repositories/plans.repository';
import { RemoveService } from './remove.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-rooms-remove-'));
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

/** Um agente mínimo, no formato de pasta. */
function agent(dir: string, slug: string): void {
  put(
    dir,
    `agents/${slug}/agent.md`,
    '---\nname: Agente\nruntime:\n  provider: claude-code\n  model: sonnet\n  effort: low\n  permissionMode: plan\n---\nTrabalhe.',
  );
}

const ROOM_FILE = [
  '---',
  'name: Revisão',
  'description: ""',
  'lead: vega',
  'members:',
  '  - vega',
  '  - sirius',
  'links:',
  '  - from: vega',
  '    to: sirius',
  '    kind: call',
  '  - from: sirius',
  '    to: vega',
  '    kind: report',
  '---',
  '',
  'Revisar os PRs.',
].join('\n');

describe('RemoveService', () => {
  test('[RMREMS-BUS-U01] removes the room folder and keeps its agents', () => {
    const dir = root();
    agent(dir, 'vega');
    put(dir, 'rooms/review/room.md', ROOM_FILE);
    expect(
      new RemoveService(new PlansRepository(new FsAdapter(dir), new FsAdapter('/'))).execute(
        'review',
      ),
    ).toStrictEqual({ ok: true, value: 'review' });
    expect(existsSync(join(dir, 'rooms/review'))).toBe(false);
    expect(existsSync(join(dir, 'agents/vega/agent.md'))).toBe(true);
  });

  test('[RMREMS-BUS-U02] a room that does not exist is not found', () => {
    expect(
      new RemoveService(new PlansRepository(new FsAdapter(root()), new FsAdapter('/'))).execute(
        'review',
      ),
    ).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'rooms/review/room.md não existe.' },
    });
  });
});
