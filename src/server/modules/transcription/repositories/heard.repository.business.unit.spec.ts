import { describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import { RecordedMock as RecordedTransport } from '../../../shared/providers/transport/mocks/recorded.mock';
import { HeardRepository } from './heard.repository';

/** A prévia do trecho em aberto antes da primeira: nenhuma saiu nem voltou. */
const UNSEEN = { text: '', asked: false, cuts: 0, samples: 0, owed: false };

/** O estado de uma gravação que acabou de começar a ser ouvida. */
const FRESH = {
  sequences: [],
  open: new Int16Array(0),
  texts: [],
  waiting: [],
  hearing: undefined,
  valid: true,
  cuts: 0,
  preview: UNSEEN,
};

/** O estado que já não vale: sem amostras, textos nem prévia. */
const INVALID = {
  open: new Int16Array(0),
  texts: [],
  waiting: [],
  hearing: undefined,
  valid: false,
  cuts: 0,
  preview: UNSEEN,
};

/** Um repository com um trecho fechado já com o modelo (`um`) e o trecho em aberto com áudio. */
function hearing(transport?: RecordedTransport): HeardRepository {
  const heard = new HeardRepository(transport);
  heard.join('rec-t1', 0, Int16Array.of(1, 2, 3, 4));
  heard.close('rec-t1', 2);
  heard.next('rec-t1');
  heard.hear('rec-t1', Promise.resolve(ok('um')));
  return heard;
}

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
      {
        ...FRESH,
        sequences: [0],
        open: Int16Array.of(5, 6),
        texts: ['um'],
        cuts: 2,
        preview: { ...UNSEEN, owed: true },
      },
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
    ]).toStrictEqual([undefined, undefined, { ...INVALID, sequences: [0], cuts: 1 }]);
  });

  test('[HEARD-BUS-U08] the text of a segment that comes back after the state was invalidated is not kept', () => {
    const heard = new HeardRepository();
    heard.join('rec-t1', 0, Int16Array.of(1, 2, 3, 4));
    heard.close('rec-t1', 2);
    heard.next('rec-t1');
    heard.hear('rec-t1', Promise.resolve(ok('um')));
    heard.invalidate('rec-t1');
    heard.keep('rec-t1', 'um');
    expect(heard.take('rec-t1')).toStrictEqual({ ...INVALID, sequences: [0], cuts: 1 });
  });

  test('[HEARD-BUS-U09] each kept text tells the clients all the text heard so far', () => {
    const transport = new RecordedTransport();
    const heard = new HeardRepository(transport);
    heard.join('rec-t1', 0, Int16Array.of(1, 2, 3, 4));
    heard.close('rec-t1', 4);
    heard.next('rec-t1');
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
    heard.close('rec-t1', 4);
    heard.next('rec-t1');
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
    [invalid, taken, discarded].forEach((heard) => {
      heard.join('rec-t1', 0, Int16Array.of(1, 2));
      heard.close('rec-t1', 2);
      heard.next('rec-t1');
    });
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
      preview: { ...UNSEEN, owed: true },
    });
  });

  test('[HEARD-BUS-U13] the open segment goes out as a preview only with no closed segment waiting or with the model, none on air, a valid state and new audio', () => {
    const waiting = new HeardRepository();
    waiting.join('rec-t1', 0, Int16Array.of(1, 2, 3));
    waiting.close('rec-t1', 2);
    const busy = hearing();
    const asked = new HeardRepository();
    asked.join('rec-t1', 0, Int16Array.of(1, 2));
    const first = asked.tail('rec-t1');
    const invalid = new HeardRepository();
    invalid.join('rec-t1', 0, Int16Array.of(1, 2));
    invalid.invalidate('rec-t1');
    const empty = new HeardRepository();
    empty.join('rec-t1', 0, Int16Array.of(1, 2));
    empty.close('rec-t1', 2);
    empty.next('rec-t1');
    const seen = new HeardRepository();
    seen.join('rec-t1', 0, Int16Array.of(1, 2));
    seen.tail('rec-t1');
    seen.preview('rec-t1', 'um');
    const unchanged = seen.tail('rec-t1');
    seen.join('rec-t1', 1, Int16Array.of(3));
    expect([
      waiting.tail('rec-t1'),
      busy.tail('rec-t1'),
      first,
      asked.tail('rec-t1'),
      invalid.tail('rec-t1'),
      empty.tail('rec-t1'),
      unchanged,
      seen.tail('rec-t1'),
      new HeardRepository().tail('rec-t1'),
    ]).toStrictEqual([
      undefined,
      undefined,
      Int16Array.of(1, 2),
      undefined,
      undefined,
      undefined,
      undefined,
      Int16Array.of(1, 2, 3),
      undefined,
    ]);
  });

  test('[HEARD-BUS-U14] a preview that comes back tells the closed texts and then the preview, in order', () => {
    const transport = new RecordedTransport();
    const heard = hearing(transport);
    heard.keep('rec-t1', 'um');
    const kept = [...transport.published];
    const tail = heard.tail('rec-t1');
    heard.preview('rec-t1', 'dois');
    heard.join('rec-t1', 1, Int16Array.of(5));
    heard.tail('rec-t1');
    heard.preview('rec-t1', 'dois três');
    expect([kept, tail, transport.published]).toStrictEqual([
      [],
      Int16Array.of(3, 4),
      [
        { name: 'transcription:heard', data: { id: 'rec-t1', text: 'um dois' } },
        { name: 'transcription:heard', data: { id: 'rec-t1', text: 'um dois três' } },
      ],
    ]);
  });

  test('[HEARD-BUS-U15] a preview that comes back after a cut, after the state was invalidated, taken or discarded tells nothing', () => {
    const transport = new RecordedTransport();
    const old = new HeardRepository(transport);
    const invalid = new HeardRepository(transport);
    const taken = new HeardRepository(transport);
    const discarded = new HeardRepository(transport);
    [old, invalid, taken, discarded].forEach((heard) => {
      heard.join('rec-t1', 0, Int16Array.of(1, 2, 3, 4));
      heard.tail('rec-t1');
    });
    old.close('rec-t1', 2);
    invalid.invalidate('rec-t1');
    taken.take('rec-t1');
    discarded.discard('rec-t1');
    [old, invalid, taken, discarded].forEach((heard) => heard.preview('rec-t1', 'velha'));
    expect([transport.published, old.take('rec-t1')]).toStrictEqual([
      [],
      {
        ...FRESH,
        sequences: [0],
        open: Int16Array.of(3, 4),
        waiting: [Int16Array.of(1, 2)],
        cuts: 1,
        preview: { ...UNSEEN, samples: 4 },
      },
    ]);
  });

  test('[HEARD-BUS-U16] a closed text that comes back with audio in the open segment waits for its preview, and with it empty is told', () => {
    const transport = new RecordedTransport();
    const tail = hearing(transport);
    tail.keep('rec-t1', 'um');
    const empty = new HeardRepository(transport);
    empty.join('rec-t1', 0, Int16Array.of(1, 2));
    empty.close('rec-t1', 2);
    empty.next('rec-t1');
    empty.keep('rec-t1', 'dois');
    expect([transport.published, tail.take('rec-t1')]).toStrictEqual([
      [{ name: 'transcription:heard', data: { id: 'rec-t1', text: 'dois' } }],
      {
        ...FRESH,
        sequences: [0],
        open: Int16Array.of(3, 4),
        texts: ['um'],
        cuts: 1,
        preview: { ...UNSEEN, owed: true },
      },
    ]);
  });

  test('[HEARD-BUS-U17] a preview that fails does not invalidate the state, and a closed text that waited for it is told without it', () => {
    const transport = new RecordedTransport();
    const owed = hearing(transport);
    owed.keep('rec-t1', 'um');
    owed.tail('rec-t1');
    owed.unseen('rec-t1');
    const told = [...transport.published];
    const quiet = new HeardRepository(transport);
    quiet.join('rec-t1', 0, Int16Array.of(1, 2));
    quiet.tail('rec-t1');
    quiet.unseen('rec-t1');
    expect([
      told,
      transport.published,
      owed.take('rec-t1')?.valid,
      quiet.take('rec-t1'),
    ]).toStrictEqual([
      [{ name: 'transcription:heard', data: { id: 'rec-t1', text: 'um' } }],
      [{ name: 'transcription:heard', data: { id: 'rec-t1', text: 'um' } }],
      true,
      {
        ...FRESH,
        sequences: [0],
        open: Int16Array.of(1, 2),
        preview: { ...UNSEEN, samples: 2 },
      },
    ]);
  });
});
