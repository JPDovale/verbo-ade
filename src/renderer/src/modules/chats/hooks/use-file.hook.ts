import { useEffect, useState } from 'react';
import type { chatsContract } from '../../../../../shared/contracts/chats.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Result } from '../../../../../shared/kernel/result';

/** Um arquivo do chat: uma imagem (pronta para o `src`) ou um texto (a saída de um comando). */
export type ChatFile =
  | { readonly status: 'idle' }
  | { readonly status: 'loading' }
  | { readonly status: 'image'; readonly source: string }
  | { readonly status: 'text'; readonly text: string }
  | { readonly status: 'failed'; readonly message: string };

/** O que o processo principal devolveu, como o estado do arquivo. */
function fileOf(read: Result<OutputOf<typeof chatsContract.file>, AppError>): ChatFile {
  if (!read.ok) return { status: 'failed', message: read.error.message };
  if (read.value.kind === 'text') return { status: 'text', text: read.value.text };
  return { status: 'image', source: `data:${read.value.mediaType};base64,${read.value.data}` };
}

/**
 * Um arquivo de `attachments/` ou `outputs/` do chat, lido quando há caminho (sem caminho, nada é
 * lido: a saída de um comando só é lida quando a pessoa pede para vê-la).
 */
export function useFile(id: string, path: string | undefined): ChatFile {
  const [read, setRead] = useState<{ readonly key: string; readonly file: ChatFile }>();
  const key = `${id}/${path ?? ''}`;
  useEffect(() => {
    if (path === undefined) return;
    void window.imago.chats
      .file({ id, path })
      .then((result) => setRead({ key: `${id}/${path}`, file: fileOf(result) }));
  }, [id, path]);
  if (path === undefined) return { status: 'idle' };
  return read?.key === key ? read.file : { status: 'loading' };
}
