import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Room } from '../../../../shared/schemas/room.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { PlansRepository } from '../repositories/plans.repository';
import { SaveService } from './save.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-rooms-save-'));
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

const room = {
  name: 'Revisão',
  description: '',
  lead: 'vega',
  members: ['vega', 'sirius'],
  links: [
    { from: 'vega', to: 'sirius', kind: 'call' },
    { from: 'sirius', to: 'vega', kind: 'report' },
  ],
  slug: 'review',
  brief: 'Revisar os PRs.',
} as const;

/** O service sobre uma pasta de configuração. */
function service(dir: string): SaveService {
  return new SaveService(
    new PlansRepository(new FsAdapter(dir), new FsAdapter('/')),
    new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/')),
  );
}

/** Uma pasta com os agentes da sala. */
function withAgents(): string {
  const dir = root();
  agent(dir, 'vega');
  agent(dir, 'sirius');
  return dir;
}

describe('SaveService', () => {
  test('[RMSAVS-BUS-U01] writes a room whose agents exist and whose links stay inside it', () => {
    const dir = withAgents();
    const saved = { ...room, members: [...room.members], links: [...room.links] };
    expect(service(dir).execute(saved)).toStrictEqual({ ok: true, value: saved });
    expect(readFileSync(join(dir, 'rooms/review/room.md'), 'utf8')).toBe(ROOM_FILE);
  });

  test('[RMSAVS-BUS-U02] refuses agents that do not exist or repeat, and a lead out of the room', () => {
    const dir = withAgents();
    expect(
      service(dir).execute({
        ...room,
        lead: 'altair',
        members: ['vega', 'vega', 'rigel'],
        links: [],
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-room',
        message:
          'um agente aparece duas vezes na sala; o agente rigel não existe; o líder altair não está na sala.',
      },
    });
    expect(existsSync(join(dir, 'rooms'))).toBe(false);
  });

  test('[RMSAVS-BUS-U03] refuses links out of the room, to oneself, or repeated', () => {
    expect(
      service(withAgents()).execute({
        ...room,
        members: [...room.members],
        links: [
          { from: 'vega', to: 'rigel', kind: 'call' },
          { from: 'vega', to: 'vega', kind: 'report' },
          { from: 'sirius', to: 'vega', kind: 'report' },
          { from: 'sirius', to: 'vega', kind: 'report' },
        ],
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-room',
        message:
          'a ligação vega → rigel sai da sala; o agente vega não se liga a si mesmo; uma ligação aparece duas vezes.',
      },
    });
  });

  test('[RMSAVS-BUS-U04] the same pair may both call and report: they are different links', () => {
    const saved: Room = {
      ...room,
      members: [...room.members],
      links: [
        { from: 'vega', to: 'sirius', kind: 'call' },
        { from: 'vega', to: 'sirius', kind: 'report' },
      ],
    };
    expect(service(withAgents()).execute(saved)).toStrictEqual({ ok: true, value: saved });
  });

  test('[RMSAVS-BUS-U05] an agents folder that cannot be read fails the save', () => {
    const dir = root();
    put(dir, 'agents', 'não é uma pasta');
    expect(
      service(dir).execute({ ...room, members: [...room.members], links: [...room.links] }).ok,
    ).toBe(false);
  });

  test('[RMSAVS-BUS-U06] a room of a project only takes the agents of the project', () => {
    const config = root();
    const project = root();
    agent(config, 'vega');
    agent(config, 'sirius');
    agent(join(project, '.verbo'), 'vega');
    const saving = new SaveService(
      new PlansRepository(new FsAdapter(config), new FsAdapter('/')),
      new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')),
    );
    const saved: Room = { ...room, members: [...room.members], links: [...room.links] };
    expect(saving.execute(saved, project)).toStrictEqual({
      ok: false,
      error: { code: 'invalid-room', message: 'o agente sirius não existe.' },
    });
    agent(join(project, '.verbo'), 'sirius');
    expect(saving.execute(saved, project)).toStrictEqual({ ok: true, value: saved });
    expect(existsSync(join(project, '.verbo/rooms/review/room.md'))).toBe(true);
    expect(existsSync(join(config, 'rooms'))).toBe(false);
  });
});
