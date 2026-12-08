import { useWording as useCommandsWording } from '../../commands/hooks/use-wording.hook';
import type { PlaceGroup } from '../../projects/hooks/use-place.hook';
import { useWording as useProjectsWording } from '../../projects/hooks/use-wording.hook';
import type { Context, Tiles } from './use-tiles.hook';
import { useWording } from './use-wording.hook';

/** Uma janela do lugar escolhido que a barra de atividades abre. */
export interface Tool {
  readonly icon: 'gallery' | 'lab' | 'metrics' | 'queued' | 'projectSettings';
  readonly label: string;
  /** O que a janela mostra. */
  readonly context: Context;
  /** Ela já está aberta numa aba. */
  readonly open: boolean;
}

/** O que identifica o que uma aba mostra: o tipo, o slug e o lugar. */
function keyOf(context: Context): string {
  const slug = 'slug' in context ? context.slug : '';
  const project = 'project' in context ? (context.project ?? '') : '';
  return `${context.kind}|${slug}|${project}`;
}

/**
 * As janelas do lugar escolhido, na barra de atividades: a galeria dos agentes e salas dele e, num
 * projeto, os testes, as métricas, a fila de comandos e as configurações da pessoa nele, cada uma
 * dizendo se já está aberta.
 */
export function useTools({ root, header }: PlaceGroup, tiles: Tiles): readonly Tool[] {
  const wording = useWording();
  const projects = useProjectsWording();
  const commands = useCommandsWording();
  const opened = new Set(tiles.tabs.map((tab) => keyOf(tab.context)));
  const tool = (icon: Tool['icon'], label: string, context: Context): Tool => ({
    icon,
    label,
    context,
    open: opened.has(keyOf(context)),
  });
  const gallery = tool('gallery', wording.galleryOf(header.title), {
    kind: 'gallery',
    project: root,
  });
  if (root === undefined) return [gallery];
  return [
    gallery,
    tool('lab', wording.testsOf(header.title), { kind: 'tests', slug: root }),
    tool('metrics', projects.metrics.of(header.title), { kind: 'metrics', slug: root }),
    tool('queued', commands.of(header.title), { kind: 'commands', slug: root }),
    tool('projectSettings', projects.projectSettings, { kind: 'mine', slug: root }),
  ];
}
