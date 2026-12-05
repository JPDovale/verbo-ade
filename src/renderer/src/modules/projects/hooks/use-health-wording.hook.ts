import { useWording } from './use-wording.hook';

/** Os textos da saúde de um sandbox: os pontos das portas conferidas e o do sandbox sem uma. */
type HealthWording = ReturnType<typeof useWording>['health'];

/** Os textos da saúde dos sandboxes, no idioma da interface (o mesmo do useText). */
export function useHealthWording(): HealthWording {
  return useWording().health;
}
