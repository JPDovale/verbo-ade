import { describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordsRepository } from '../repositories/records.repository';
import { ReportService } from '../services/report.service';
import { SummaryService } from '../services/summary.service';
import { SummaryHandler } from './summary.handler';

const handler = () =>
  new SummaryHandler(
    new SummaryService(
      new ReportService(new RecordsRepository(new FsAdapter('/'))),
      new FixedMock('2026-11-26T12:00:00.000Z'),
    ),
  );

describe('SummaryHandler', () => {
  test('[SUMMAR-BUS-U01] an empty store yields empty charts over the last weeks', async () => {
    const answer = await handler().handle({
      project: '/metrics-test-empty-project',
      timeZone: 'UTC',
    });
    expect(answer.ok && answer.value.overview).toStrictEqual({
      total: 0,
      verdicts: [],
      acceptance: null,
      medianMs: null,
    });
    expect(answer.ok && answer.value.days.length).toBe(369);
    expect(answer.ok && answer.value.days.at(-1)).toStrictEqual({
      day: '2026-11-26',
      at: Date.parse('2026-11-26T12:00:00.000Z'),
      total: 0,
      level: 0,
      verdicts: [],
    });
    expect(answer.ok && answer.value.weeks.points.at(-1)).toStrictEqual({
      at: Date.parse('2026-11-22T00:00:00.000Z'),
      opened: 0,
      merged: 0,
      closed: 0,
    });
    expect(answer.ok && answer.value.interactions).toStrictEqual({ opened: 0, top: 0, pulls: [] });
    expect(answer.ok && answer.value.agents).toStrictEqual([]);
    expect(answer.ok && answer.value.history).toStrictEqual({ total: 0, longest: 1, tasks: [] });
  });
});
