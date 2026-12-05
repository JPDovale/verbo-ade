import { useCallback, useEffect, useState } from 'react';
import type { CommandQueue } from '../../../../../shared/schemas/command.schema';

type SettingsState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly queue: CommandQueue }
  | { readonly status: 'failed'; readonly message: string };

export interface Settings {
  readonly state: SettingsState;
  /** Grava a fila do projeto: o erro, se não deu (`null`, se deu). */
  readonly save: (queue: CommandQueue) => Promise<string | null>;
}

/** A configuração da fila de comandos de um projeto (o `.verbo/commands.yaml`), e gravá-la. */
export function useSettings(project: string): Settings {
  const [state, setState] = useState<SettingsState>({ status: 'loading' });
  useEffect(() => {
    let current = true;
    void window.verbo.commands.settings({ project }).then((read) => {
      if (!current) return;
      setState(
        read.ok
          ? { status: 'ready', queue: read.value }
          : { status: 'failed', message: read.error.message },
      );
    });
    return () => {
      current = false;
    };
  }, [project]);
  const save = useCallback(
    async (queue: CommandQueue): Promise<string | null> => {
      const saved = await window.verbo.commands.save({ project, ...queue });
      if (!saved.ok) return saved.error.message;
      setState({ status: 'ready', queue: saved.value });
      return null;
    },
    [project],
  );
  return { state, save };
}
