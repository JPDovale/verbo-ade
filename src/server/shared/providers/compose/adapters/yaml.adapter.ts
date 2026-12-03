import { isMap, isNode, isScalar, isSeq, parseDocument, visit, type Document } from 'yaml';
import type { AppError } from '../../../../../shared/kernel/error';
import { relocate } from '../../../../../shared/kernel/relocate';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import {
  ComposeProvider,
  type ComposeService,
  type Inspected,
  type Published,
  type Rewrite,
} from '../compose.provider';

/** O `profile` dos serviços desligados num sandbox: ninguém o liga. */
const OFF_PROFILE = 'verbo-desligado';

/** Um pedaço de uma porta curta (`ip:host:alvo/proto`), com o texto como está e o número, se dá. */
interface Part {
  readonly text: string;
  /** O número (ou o padrão da variável, em `${X:-5432}`); `null` sem número. */
  readonly number: number | null;
}

/** Divide `a:b:c` nos `:` de fora das variáveis (`${BIND:-0.0.0.0}:5432:5432`). */
function split(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of text) {
    if (char === ':' && depth === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    if (char === '{') depth += 1;
    if (char === '}') depth -= 1;
    current += char;
  }
  return [...parts, current];
}

/** O número de um pedaço: o literal, ou o padrão da variável; `null` sem nenhum. */
function numberOf(text: string): number | null {
  const literal = /^\d+$/.exec(text);
  if (literal) return Number(text);
  const fallback = /^\$\{[A-Za-z_][A-Za-z0-9_]*:?-(\d+)\}$/.exec(text);
  return fallback?.[1] === undefined ? null : Number(fallback[1]);
}

/** Um intervalo (`4317-4318`) ou uma porta, como a lista de portas. */
function rangeOf(text: string): Part[] {
  const range = /^(\d+)-(\d+)$/.exec(text);
  if (!range) return [{ text, number: numberOf(text) }];
  const [first, last] = [Number(range[1]), Number(range[2])];
  return Array.from({ length: last - first + 1 }, (_, at) => ({
    text: String(first + at),
    number: first + at,
  }));
}

/** As portas de um item curto (`"127.0.0.1:8090:8090"`, `6379:6379`, `"4317-4318:4317-4318"`). */
function shortPorts(service: string, item: string): Published[] {
  const [body = '', protocol = 'tcp'] = item.split('/');
  const parts = split(body);
  const target = parts.at(-1) ?? '';
  const host = parts.length >= 2 ? (parts.at(-2) ?? '') : null;
  const ip = parts.length >= 3 ? parts.slice(0, -2).join(':') : null;
  const targets = rangeOf(target);
  const hosts = host === null ? targets.map(() => null) : rangeOf(host);
  return targets.flatMap((one, at) => {
    if (one.number === null) return [];
    const published = hosts[at];
    return [
      {
        service,
        target: one.number,
        protocol,
        ip,
        host: published === undefined || published === null ? null : published.number,
      },
    ];
  });
}

/** A porta de um item longo (`{ target: 5432, published: "5432", host_ip: … }`). */
function longPort(service: string, item: Record<string, unknown>): Published[] {
  const target = Number(item.target);
  if (!Number.isInteger(target)) return [];
  const published = item.published === undefined ? null : numberOf(String(item.published));
  return [
    {
      service,
      target,
      protocol: typeof item.protocol === 'string' ? item.protocol : 'tcp',
      ip: typeof item.host_ip === 'string' ? item.host_ip : null,
      host: published,
    },
  ];
}

/** As portas de um item da lista `ports`, curto ou longo. */
function portsOf(service: string, item: unknown): Published[] {
  if (typeof item === 'string' || typeof item === 'number')
    return shortPorts(service, String(item));
  return typeof item === 'object' && item !== null ? longPort(service, { ...item }) : [];
}

/** Uma lista (as portas herdadas), ou nenhuma. */
function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? [...value] : [];
}

/** A chave de uma porta publicada, para achar a porta do sandbox dela. */
function keyOf(published: Published): string {
  return `${published.service}|${String(published.target)}|${published.protocol}|${published.ip ?? ''}`;
}

/** A porta curta de novo, com a porta do sandbox no host. */
function shortOf(published: Published, port: number): string {
  const protocol = published.protocol === 'tcp' ? '' : `/${published.protocol}`;
  const ip = published.ip === null ? '' : `${published.ip}:`;
  return `${ip}${String(port)}:${String(published.target)}${protocol}`;
}

/** O compose como dados (âncoras e `<<` resolvidos), para ler as portas. */
function dataOf(document: Document): Record<string, unknown> {
  const data: unknown = document.toJS({ maxAliasCount: -1 });
  return typeof data === 'object' && data !== null ? { ...data } : {};
}

/** Os serviços do compose, pelo nome. */
function servicesOf(data: Record<string, unknown>): [string, Record<string, unknown>][] {
  const { services } = data;
  if (typeof services !== 'object' || services === null) return [];
  return Object.entries(services).flatMap(([name, service]: [string, unknown]) =>
    typeof service === 'object' && service !== null ? [[name, { ...service }]] : [],
  );
}

/** Os serviços de que um depende: a lista do `depends_on`, ou as chaves dele na forma longa. */
function needsOf(service: Record<string, unknown>): string[] {
  const needs: unknown = service.depends_on;
  if (Array.isArray(needs)) return needs.filter((need): need is string => typeof need === 'string');
  return typeof needs === 'object' && needs !== null ? Object.keys(needs) : [];
}

/** O arquivo lido pelo `yaml` (com o `<<` das âncoras), ou o erro de sintaxe. */
function parse(text: string): Result<Document, AppError> {
  const document = parseDocument(text, { merge: true });
  const [first] = document.errors;
  return first === undefined
    ? ok(document)
    : fail({
        code: 'invalid-compose',
        message: `O compose não é um YAML válido: ${first.message}`,
      });
}

/** Os composes pelo pacote `yaml`: o documento é editado no lugar (comentários e âncoras ficam). */
export class YamlAdapter extends ComposeProvider {
  override inspect(text: string): Result<Inspected, AppError> {
    const document = parse(text);
    if (!document.ok) return document;
    const data = dataOf(document.value);
    const services = servicesOf(data);
    const published = services.flatMap(([name, service]) =>
      Array.isArray(service.ports)
        ? service.ports.flatMap((item: unknown) => portsOf(name, item))
        : [],
    );
    return ok({
      name: typeof data.name === 'string' ? data.name : null,
      // Só as que ocupam uma porta conhecida do host disputam alguma coisa.
      published: published.filter((port) => port.host !== null),
      services: services.map(([name, service]): ComposeService => ({
        name,
        needs: needsOf(service),
      })),
    });
  }

  override rewrite(text: string, rewrite: Rewrite): Result<string, AppError> {
    const parsed = parse(text);
    if (!parsed.ok) return parsed;
    const document = parsed.value;
    const leased = new Map(rewrite.ports.map((port) => [keyOf(port), port.port]));
    const off = new Set(rewrite.off ?? []);
    // As portas como o compose as vê (com as herdadas por `<<: *âncora`), por serviço.
    const resolved = new Map(
      servicesOf(dataOf(document)).map(([name, service]) => [name, service.ports]),
    );
    document.set('name', rewrite.project);
    const services = document.get('services');
    if (isMap(services))
      for (const pair of services.items) {
        const name = isScalar(pair.key) ? String(pair.key.value) : '';
        const service = pair.value;
        if (!isMap(service)) continue;
        service.delete('container_name');
        // Desligado, o `up` sem nomes não liga o profile dele; nomeado, quem o deixa de fora é o
        // `docker` do sandbox (o compose ligaria o profile).
        if (off.has(name)) service.set('profiles', document.createNode([OFF_PROFILE]));
        const own = service.get('ports');
        const inherited = resolved.get(name);
        // Herdadas, as portas ganham uma lista própria no serviço (a âncora fica como está).
        const nodes: unknown[] = isSeq(own) ? own.items : listOf(inherited);
        if (nodes.length === 0) continue;
        const items = nodes.flatMap((node: unknown): unknown[] => {
          const item: unknown = isNode(node) ? node.toJSON() : node;
          const found = portsOf(name, item);
          if (!found.some((port) => leased.has(keyOf(port))))
            return [isNode(node) ? node : document.createNode(node)];
          return found.map((port) => shortOf(port, leased.get(keyOf(port)) ?? port.host ?? 0));
        });
        service.set('ports', document.createNode(items));
      }
    visit(document, {
      Scalar(_key, node) {
        if (typeof node.value === 'string') node.value = relocate(node.value, rewrite.moves);
      },
    });
    return ok(document.toString({ lineWidth: 0 }));
  }
}
