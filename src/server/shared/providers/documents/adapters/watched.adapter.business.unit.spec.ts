import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from './fs.adapter';
import { WatchedAdapter } from './watched.adapter';

const root = mkdtempSync(join(tmpdir(), 'verbo-watched-'));
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('WatchedAdapter', () => {
  test('[WATC-BUS-U01] each write that worked is told with its path; reads and failed writes are not', () => {
    const told: string[] = [];
    const disk = new WatchedAdapter(new FsAdapter(root), (path) => told.push(path));
    disk.publish('metrics/a.json', '{}\n', true);
    disk.publish('metrics/a.json', '{"outro": 1}\n', true);
    disk.writeData('b.json', { b: 1 });
    disk.appendLine('c.jsonl', '{}');
    expect(disk.readData('b.json')).toStrictEqual({ ok: true, value: { b: 1 } });
    disk.remove('c.jsonl');
    expect(told).toStrictEqual(['metrics/a.json', 'b.json', 'c.jsonl', 'c.jsonl']);
  });
});
