import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import type { Revision } from '../../projects/hooks/use-revision.hook';
import { useLibrary as useRooms } from '../../rooms/hooks/use-library.hook';
import { useLibrary } from './use-library.hook';

export interface CrewLibraries {
  readonly agents: readonly Agent[];
  readonly rooms: readonly Room[];
  readonly library: ReturnType<typeof useLibrary>;
  readonly roomsLibrary: ReturnType<typeof useRooms>;
}

/** Os agentes e as salas de um lugar (a pasta pessoal ou um projeto), vazios enquanto não chegam. */
export function useCrew(project: string | undefined, revision?: Revision): CrewLibraries {
  const library = useLibrary(project, revision);
  const roomsLibrary = useRooms(project, revision);
  return {
    agents: library.state.status === 'ready' ? library.state.agents : [],
    rooms: roomsLibrary.state.status === 'ready' ? roomsLibrary.state.rooms : [],
    library,
    roomsLibrary,
  };
}
