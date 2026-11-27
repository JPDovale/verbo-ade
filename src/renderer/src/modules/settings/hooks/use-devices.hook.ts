import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Device } from '../../../../../shared/schemas/host.schema';

type DevicesState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly devices: readonly Device[] }
  | { readonly status: 'failed'; readonly error: AppError };

/** Um código de pareamento recém-criado e por quantos minutos ele vale. */
interface Pairing {
  readonly code: string;
  readonly minutes: number;
}

export interface Devices {
  readonly state: DevicesState;
  /** O último código criado (nenhum antes de pedir um). */
  readonly pairing: Pairing | undefined;
  /** Cria um código de pareamento e relê as máquinas: o erro, se não deu. */
  readonly pair: () => Promise<AppError | undefined>;
  /** Revoga uma máquina (o token dela para de valer) e relê a lista: o erro, se não deu. */
  readonly revoke: (id: string) => Promise<AppError | undefined>;
}

/** As máquinas pareadas com o servidor em uso: parear uma nova, listar e revogar. */
export function useDevices(): Devices {
  const [state, setState] = useState<DevicesState>({ status: 'loading' });
  const [pairing, setPairing] = useState<Pairing | undefined>();
  const list = useCallback(
    () =>
      window.verbo.devices
        .list({})
        .then((result) =>
          setState(
            result.ok
              ? { status: 'ready', devices: result.value.devices }
              : { status: 'failed', error: result.error },
          ),
        ),
    [],
  );
  useEffect(() => {
    void list();
  }, [list]);
  return {
    state,
    pairing,
    pair: () =>
      window.verbo.devices.pair({}).then(async (result) => {
        if (!result.ok) return result.error;
        setPairing(result.value);
        await list();
        return;
      }),
    revoke: (id) =>
      window.verbo.devices.revoke({ id }).then(async (result) => {
        await list();
        return result.ok ? undefined : result.error;
      }),
  };
}
