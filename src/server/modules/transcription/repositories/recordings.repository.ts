import { transcriptionEvents } from '../../../../shared/contracts/transcription.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import {
  recordingFileStored,
  type Recording,
  type RecordingFile,
} from '../../../../shared/schemas/transcription.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/** A pasta das gravações, na pasta privada (o áudio da pessoa não vai para a configuração versionada). */
const FOLDER = 'recordings';

/** Quantos dígitos o número de um pedaço tem no nome do arquivo (a ordem do nome é a do áudio). */
const DIGITS = 6;

function folderOf(id: string): string {
  return `${FOLDER}/${id}`;
}

function chunksOf(id: string): string {
  return `${folderOf(id)}/chunks`;
}

/**
 * As gravações, uma pasta cada em `recordings/<id>/`: o `recording.json` (quando começou, quantos
 * segundos chegaram, o estado e o texto) e os pedaços do áudio em `chunks/`, um arquivo por pedaço,
 * gravado inteiro assim que chega. Cada mudança é avisada aos clientes (`transcription:changed`).
 */
export class RecordingsRepository {
  constructor(
    private readonly documents: DocumentsProvider,
    private readonly transport?: TransportProvider,
  ) {}

  read(id: string): Result<RecordingFile, AppError> {
    return recordingFileStored.load(
      (path) => this.documents.readData(path),
      `${folderOf(id)}/recording.json`,
      'recording-invalid',
    );
  }

  /** A gravação como a interface a vê (sem a versão do arquivo). */
  view({ id, startedAt, seconds, status, text, error }: RecordingFile): Recording {
    return { id, startedAt, seconds, status, text, error };
  }

  /** Grava o `recording.json` inteiro (criando a pasta da gravação, se for nova). */
  save(recording: RecordingFile): Result<RecordingFile, AppError> {
    const written = this.documents.writeData(`${folderOf(recording.id)}/recording.json`, recording);
    if (!written.ok) return written;
    this.transport?.publish(transcriptionEvents.changed, {}, 'recordings');
    return ok(recording);
  }

  /** As gravações que se deixam ler, da mais nova para a mais velha (uma estragada fica de fora). */
  list(): Result<readonly RecordingFile[], AppError> {
    const entries = this.documents.list(FOLDER);
    if (!entries.ok) return entries;
    const recordings = entries.value
      .filter((entry) => entry.kind === 'folder')
      .map((entry) => this.read(entry.name))
      .flatMap((read) => (read.ok ? [read.value] : []));
    return ok(recordings.toSorted((one, other) => other.startedAt.localeCompare(one.startedAt)));
  }

  /** Guarda um pedaço do áudio (em base64) com o número dele; o mesmo número de novo o substitui. */
  addChunk(id: string, sequence: number, data: string): Result<string, AppError> {
    const name = String(sequence).padStart(DIGITS, '0');
    return this.documents.writeBytes(`${chunksOf(id)}/${name}.pcm`, data);
  }

  /** Os números dos pedaços que estão no disco, na ordem do áudio. */
  sequences(id: string): Result<readonly number[], AppError> {
    const names = this.names(id);
    return names.ok ? ok(names.value.map((name) => Number(name.slice(0, -'.pcm'.length)))) : names;
  }

  /** Os pedaços do áudio, em base64, na ordem em que foram gravados. */
  chunks(id: string): Result<readonly string[], AppError> {
    const names = this.names(id);
    if (!names.ok) return names;
    const chunks: string[] = [];
    for (const name of names.value) {
      const read = this.documents.readBytes(`${chunksOf(id)}/${name}`);
      if (!read.ok) return read;
      chunks.push(read.value);
    }
    return ok(chunks);
  }

  /** Os nomes dos arquivos dos pedaços, na ordem do áudio (a do nome). */
  private names(id: string): Result<readonly string[], AppError> {
    const entries = this.documents.list(chunksOf(id));
    if (!entries.ok) return entries;
    return ok(
      entries.value
        .filter((entry) => entry.kind === 'file' && entry.name.endsWith('.pcm'))
        .map((entry) => entry.name)
        .toSorted(),
    );
  }

  /** Apaga a gravação inteira: o áudio e o texto. */
  remove(id: string): Result<string, AppError> {
    const removed = this.documents.remove(folderOf(id));
    if (!removed.ok) return removed;
    this.transport?.publish(transcriptionEvents.changed, {}, 'recordings');
    return ok(id);
  }
}
