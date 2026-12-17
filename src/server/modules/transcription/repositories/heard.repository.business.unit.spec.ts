import { describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import { RecordedMock as RecordedTransport } from '../../../shared/providers/transport/mocks/recorded.mock';
import { HeardRepository } from './heard.repository';

/** O estado de uma gravação que acabou de começar a ser ouvida. */
const FRESH = {
  sequences: [],
  open: new Int16Array(0),
  texts: [],
  waiting: [],
  hearing: undefined,
  valid: true,
};

/** O estado que já não vale: sem amostras nem textos. */
const INVALID = {
  open: new Int16Array(0),
  texts: [],
  waiting: [],
  hearing: undefined,
  valid: false,
};

describe('HeardRepository', () => {
  test('[HEARD-BUS-U01] joins the pieces in order at the end of the open segment', () => {
    const heard = new HeardRepository();
    expect([
      heard.join('rec-t1', 0, Int16Array.of(1, 2)),
      heard.join('rec-t1', 1, Int16Array.of(3)),
      heard.join('rec-t1', 3, Int16Array.of(4)),
      heard.take('rec-t1'),
    ]).toStrictEqual([
      Int16Array.of(1, 2),
      Int16Array.of(1, 2, 3),
      Int16Array.of(1, 2, 3, 4),
      { ...FRESH, sequences: [0, 1, 3], open: Int16Array.of(1, 2, 3, 4) },
    ]);
  });

  test('[HEARD-BUS-U02] a repeated piece invalidates the state and lets go of the samples', () => {
    const heard = new HeardRepository();
    expect([
      heard.join('rec-t1', 0, Int16Array.of(1, 2)),
      heard.join('rec-t1', 0, Int16Array.of(1, 2)),
      heard.join('rec-t1', 1, Int16Array.of(3)),
      heard.take('rec-t1'),
    ]).toStrictEqual([Int16Array.of(1, 2), undefined, undefined, { ...INVALID, sequences: [0] }]);
  });

  test('[HEARD-BUS-U03] a piece out of order invalidates the state', () => {
    const heard = new HeardRepository();
    expect([
      heard.join('rec-t1', 0, Int16Array.of(1)),
      heard.join('rec-t1', 2, Int16Array.of(3)),
      heard.join('rec-t1', 1, Int16Array.of(2)),
      heard.take('rec-t1'),
    ]).toStrictEqual([
      Int16Array.of(1),
      Int16Array.of(1, 3),
      undefined,
      { ...INVALID, sequences: [0, 2] },
    ]);
  });

  test('[HEARD-BUS-U04] keeps only the recording on air', () => {
    const heard = new HeardRepository();
    heard.join('rec-old', 0, Int16Array.of(1));
    heard.join('rec-t1', 0, Int16Array.of(2));
    expect([heard.size(), heard.take('rec-old'), heard.take('rec-t1')]).toStrictEqual([
      1,
      undefined,
      { ...FRESH, sequences: [0], open: Int16Array.of(2) },
    ]);
  });

  test('[HEARD-BUS-U05] discarding (another recording, transcribing, deleting) leaves nothing behind', () => {
    const another = new HeardRepository();
    const transcribed = new HeardRepository();
    const deleted = new HeardRepository();
    [another, transcribed, deleted].forEach((heard) =>
      heard.join('rec-t1', 0, Int16Array.of(1, 2)),
    );
    another.discard();
    transcribed.take('rec-t1');
    deleted.discard('rec-t1');
    expect([another.size(), transcribed.size(), deleted.size()]).toStrictEqual([0, 0, 0]);
  });

  test('[HEARD-BUS-U06] sends one closed segment at a time and keeps the text of each', () => {
    const heard = new HeardRepository();
    heard.join('rec-t1', 0, Int16Array.of(1, 2, 3, 4, 5, 6));
    const open = [heard.close('rec-t1', 2), heard.close('rec-t1', 2)];
    const first = heard.next('rec-t1');
    heard.hear('rec-t1', Promise.resolve(ok('um')));
    const busy = heard.next('rec-t1');
    heard.keep('rec-t1', 'um');
    expect([open, first, busy, heard.next('rec-t1'), heard.take('rec-t1')]).toStrictEqual([
      [Int16Array.of(3, 4, 5, 6), Int16Array.of(5, 6)],
      Int16Array.of(1, 2),
      undefined,
      Int16Array.of(3, 4),
      { ...FRESH, sequences: [0], open: Int16Array.of(5, 6), texts: ['um'] },
    ]);
  });

  test('[HEARD-BUS-U07] an invalid state sends nothing more to the model', () => {
    const heard = new HeardRepository();
    heard.join('rec-t1', 0, Int16Array.of(1, 2, 3, 4));
    heard.close('rec-t1', 2);
    heard.invalidate('rec-t1');
    expect([
      heard.next('rec-t1'),
      heard.join('rec-t1', 1, Int16Array.of(5)),
      heard.take('rec-t1'),
    ]).toStrictEqual([undefined, undefined, { ...INVALID, sequences: [0] }]);
  });

  test('[HEARD-BUS-U08] the text of a segment that comes back after the state was invalidated is not kept', () => {
    const heard = new HeardRepository();
    heard.join('rec-t1', 0, Int16Array.of(1, 2, 3, 4));
    heard.close('rec-t1', 2);
    heard.next('rec-t1');
    heard.hear('rec-t1', Promise.resolve(ok('um')));
    heard.invalidate('rec-t1');
    heard.keep('rec-t1', 'um');
    expect(heard.take('rec-t1')).toStrictEqual({ ...INVALID, sequences: [0] });
  });

  test('[HEARD-BUS-U09] each kept text tells the clients all the text heard so far', () => {
    const transport = new RecordedTransport();
    const heard = new HeardRepository(transport);
    heard.join('rec-t1', 0, Int16Array.of(1, 2, 3, 4));
    heard.keep('rec-t1', 'olá');
    const first = [...transport.published];
    heard.keep('rec-t1', 'mundo');
    expect([first, transport.published]).toStrictEqual([
      [{ name: 'transcription:heard', data: { id: 'rec-t1', text: 'olá' } }],
      [
        { name: 'transcription:heard', data: { id: 'rec-t1', text: 'olá' } },
        { name: 'transcription:heard', data: { id: 'rec-t1', text: 'olá mundo' } },
      ],
    ]);
  });

  test('[HEARD-BUS-U10] a segment with no text does not enter the text heard so far', () => {
    const transport = new RecordedTransport();
    const heard = new HeardRepository(transport);
    heard.join('rec-t1', 0, Int16Array.of(1, 2, 3, 4));
    heard.keep('rec-t1', '');
    heard.keep('rec-t1', 'olá');
    heard.keep('rec-t1', '');
    expect(transport.published).toStrictEqual([
      { name: 'transcription:heard', data: { id: 'rec-t1', text: '' } },
      { name: 'transcription:heard', data: { id: 'rec-t1', text: 'olá' } },
      { name: 'transcription:heard', data: { id: 'rec-t1', text: 'olá' } },
    ]);
  });

  test('[HEARD-BUS-U11] tells nothing of an invalid state, nor after the state was taken or discarded', () => {
    const transport = new RecordedTransport();
    const invalid = new HeardRepository(transport);
    const taken = new HeardRepository(transport);
    const discarded = new HeardRepository(transport);
    [invalid, taken, discarded].forEach((heard) => heard.join('rec-t1', 0, Int16Array.of(1, 2)));
    invalid.invalidate('rec-t1');
    taken.take('rec-t1');
    discarded.discard('rec-t1');
    [invalid, taken, discarded].forEach((heard) => heard.keep('rec-t1', 'olá'));
    expect([transport.published, invalid.take('rec-t1')?.texts]).toStrictEqual([[], []]);
  });

  test('[HEARD-BUS-U12] without a transport, keeps the text and fails at nothing', () => {
    const heard = new HeardRepository();
    heard.join('rec-t1', 0, Int16Array.of(1, 2));
    heard.keep('rec-t1', 'olá');
    expect(heard.take('rec-t1')).toStrictEqual({
      ...FRESH,
      sequences: [0],
      open: Int16Array.of(1, 2),
      texts: ['olá'],
    });
  });
});
