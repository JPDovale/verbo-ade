import { useState } from 'react';
import { slugify } from '../../../../../shared/kernel/slug';
import type { Link, Room } from '../../../../../shared/schemas/room.schema';

type Kind = Link['kind'];

/** O que a criação de uma sala junta. */
interface Plan {
  readonly name: string;
  readonly brief: string;
  /** Vazio enquanto a sala não tem agentes. */
  readonly lead: string;
  readonly members: readonly string[];
  readonly links: readonly Link[];
}

const EMPTY: Plan = { name: '', brief: '', lead: '', members: [], links: [] };

export interface PlanEditor {
  readonly plan: Plan;
  readonly change: (patch: Partial<Pick<Plan, 'name' | 'brief'>>) => void;
  /** Põe ou tira um agente; o primeiro que entra lidera, e quem sai leva as ligações dele. */
  readonly toggleMember: (slug: string) => void;
  readonly makeLead: (slug: string) => void;
  /** Liga ou desliga `from` → `to` (chamar ou reportar). */
  readonly toggleLink: (from: string, to: string, kind: Kind) => void;
  readonly hasLink: (from: string, to: string, kind: Kind) => boolean;
  /** Recomeça do zero (outra sala), já com o agente dado, se houver, liderando. */
  readonly reset: (first?: string) => void;
  /** Tira todos os agentes (a sala passou para outro espaço, com outros agentes). */
  readonly leave: () => void;
  /** Já existe uma sala com o nome dado. */
  readonly taken: boolean;
  /** A sala pronta para gravar: com nome livre e ao menos um agente. */
  readonly room: Room | undefined;
}

function same(link: Link, from: string, to: string, kind: Kind): boolean {
  return link.from === from && link.to === to && link.kind === kind;
}

/** A sala sem o agente: fora dos membros e das ligações; se liderava, o próximo lidera. */
function without(plan: Plan, slug: string): Plan {
  const members = plan.members.filter((member) => member !== slug);
  return {
    ...plan,
    members,
    lead: plan.lead === slug ? (members[0] ?? '') : plan.lead,
    links: plan.links.filter((link) => link.from !== slug && link.to !== slug),
  };
}

/** A sala com o agente; o primeiro a entrar lidera. */
function joined(plan: Plan, slug: string): Plan {
  return { ...plan, members: [...plan.members, slug], lead: plan.lead || slug };
}

/**
 * O rascunho de uma sala: o nome, a missão, os agentes (um deles lidera) e o fluxo entre eles, quem
 * chama quem e quem manda relatos a quem.
 */
export function usePlan(rooms: readonly Room[]): PlanEditor {
  const [plan, setPlan] = useState<Plan>(EMPTY);
  const slug = slugify(plan.name);
  const taken = rooms.some((room) => room.slug === slug);
  const hasLink = (from: string, to: string, kind: Kind): boolean =>
    plan.links.some((link) => same(link, from, to, kind));
  const ready = slug !== '' && !taken && plan.members.length > 0;
  return {
    plan,
    change: (patch) => setPlan((current) => ({ ...current, ...patch })),
    toggleMember: (member) =>
      setPlan((current) =>
        current.members.includes(member) ? without(current, member) : joined(current, member),
      ),
    makeLead: (member) => setPlan((current) => ({ ...current, lead: member })),
    toggleLink: (from, to, kind) =>
      setPlan((current) => ({
        ...current,
        links: current.links.some((link) => same(link, from, to, kind))
          ? current.links.filter((link) => !same(link, from, to, kind))
          : [...current.links, { from, to, kind }],
      })),
    hasLink,
    reset: (first) => setPlan(first ? joined(EMPTY, first) : EMPTY),
    leave: () => setPlan(({ name, brief }) => ({ ...EMPTY, name, brief })),
    taken,
    room: ready
      ? {
          slug,
          name: plan.name.trim(),
          description: '',
          lead: plan.lead,
          members: [...plan.members],
          links: [...plan.links],
          brief: plan.brief.trim(),
        }
      : undefined,
  };
}
