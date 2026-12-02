import { describe, expect, test } from 'vitest';
import { YamlAdapter } from './yaml.adapter';

/** O compose de um projeto: portas curtas, longas, intervalos, variáveis, âncoras e comentários. */
const COMPOSE = `# O ambiente local da loja
name: loja

x-env: &env
  TZ: America/Sao_Paulo
  OTEL_EXPORTER_OTLP_ENDPOINT: http://host.docker.internal:4317

services:
  db:
    image: postgres:16
    container_name: loja-db # fixo
    environment:
      <<: *env
      POSTGRES_PASSWORD: loja
    ports:
      - "127.0.0.1:5432:5432"
  redis:
    image: redis:7
    ports:
      - 6379:6379
      - "9121"
  collector:
    image: otel/opentelemetry-collector:0.98.0
    ports:
      - "4317-4318:4317-4318"
  jaeger:
    image: jaegertracing/all-in-one
    ports:
      - "\${BIND:-0.0.0.0}:\${JAEGER_PORT:-16686}:16686"
      - "6831:6831/udp"
  api:
    build: .
    environment:
      DATABASE_URL: postgres://loja:loja@host.docker.internal:5432/loja
      REDIS_URL: redis://localhost:\${REDIS_PORT:-6379}
      INTERNAL: http://collector:4317
    ports:
      - target: 3333
        published: "3333"
        host_ip: 127.0.0.1
      - target: 9229
      - target: 8080
        published: \${WEB_PORT:-8080}
        protocol: tcp
`;

/** As portas que o COMPOSE publica no host, na ordem. */
const PUBLISHED = [
  { service: 'db', target: 5432, protocol: 'tcp', ip: '127.0.0.1', host: 5432 },
  { service: 'redis', target: 6379, protocol: 'tcp', ip: null, host: 6379 },
  { service: 'collector', target: 4317, protocol: 'tcp', ip: null, host: 4317 },
  { service: 'collector', target: 4318, protocol: 'tcp', ip: null, host: 4318 },
  { service: 'jaeger', target: 16686, protocol: 'tcp', ip: '${BIND:-0.0.0.0}', host: 16686 },
  { service: 'jaeger', target: 6831, protocol: 'udp', ip: null, host: 6831 },
  { service: 'api', target: 3333, protocol: 'tcp', ip: '127.0.0.1', host: 3333 },
  { service: 'api', target: 8080, protocol: 'tcp', ip: null, host: 8080 },
] as const;

/** Os serviços do COMPOSE, na ordem: nenhum depende de outro. */
const SERVICES = ['db', 'redis', 'collector', 'jaeger', 'api'].map((name) => ({ name, needs: [] }));

describe('YamlAdapter', () => {
  test('[YAML-BUS-U01] reads the name and every port published on the host, short and long, ranges and variables included', () => {
    expect(new YamlAdapter().inspect(COMPOSE)).toStrictEqual({
      ok: true,
      value: { name: 'loja', published: PUBLISHED, services: SERVICES },
    });
  });

  test('[YAML-BUS-U02] ports only inside the container and a compose without services publish nothing', () => {
    const adapter = new YamlAdapter();
    expect(
      adapter.inspect(
        'services:\n  a:\n    ports:\n      - "9000"\n      - 9001\n      - target: 80\n',
      ),
    ).toStrictEqual({
      ok: true,
      value: { name: null, published: [], services: [{ name: 'a', needs: [] }] },
    });
    expect(adapter.inspect('')).toStrictEqual({
      ok: true,
      value: { name: null, published: [], services: [] },
    });
    expect(adapter.inspect('services: 3\n')).toStrictEqual({
      ok: true,
      value: { name: null, published: [], services: [] },
    });
  });

  test('[YAML-BUS-U03] the ports a service takes from an anchor (<<) are read too', () => {
    expect(
      new YamlAdapter().inspect(
        'x-otel: &otel\n  image: otel\n  ports:\n    - "4317:4317"\nservices:\n  collector:\n    <<: *otel\n',
      ),
    ).toStrictEqual({
      ok: true,
      value: {
        name: null,
        published: [{ service: 'collector', target: 4317, protocol: 'tcp', ip: null, host: 4317 }],
        services: [{ name: 'collector', needs: [] }],
      },
    });
  });

  test('[YAML-BUS-U04] a text that is not YAML is refused', () => {
    expect(new YamlAdapter().inspect('services:\n  a: [\n')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-compose',
        message:
          'O compose não é um YAML válido: Flow sequence in block collection must be sufficiently indented and end with a ] at line 3, column 1:\n\n  a: [\n\n^\n',
      },
    });
  });

  test('[YAML-BUS-U05] the rewrite takes the fixed container names out, names the project and puts each leased port on the host, keeping comments, anchors and the rest', () => {
    // O redis fica sem porta do sandbox: a porta dele fica como está.
    const leased = [
      { ...PUBLISHED[0], port: 20000 },
      { ...PUBLISHED[2], port: 20002 },
      { ...PUBLISHED[3], port: 20003 },
      { ...PUBLISHED[4], port: 20004 },
      { ...PUBLISHED[5], port: 20005 },
      { ...PUBLISHED[6], port: 20006 },
      { ...PUBLISHED[7], port: 20007 },
    ];
    expect(
      new YamlAdapter().rewrite(COMPOSE, {
        project: 'loja-loja-t1',
        ports: leased,
        moves: { 5432: 20000, 6379: 20009, 4317: 20002 },
      }),
    ).toStrictEqual({
      ok: true,
      value: `# O ambiente local da loja
name: loja-loja-t1

x-env: &env
  TZ: America/Sao_Paulo
  OTEL_EXPORTER_OTLP_ENDPOINT: http://host.docker.internal:20002

services:
  db:
    image: postgres:16
    environment:
      <<: *env
      POSTGRES_PASSWORD: loja
    ports:
      - 127.0.0.1:20000:5432
  redis:
    image: redis:7
    ports:
      - 6379:6379
      - "9121"
  collector:
    image: otel/opentelemetry-collector:0.98.0
    ports:
      - 20002:4317
      - 20003:4318
  jaeger:
    image: jaegertracing/all-in-one
    ports:
      - \${BIND:-0.0.0.0}:20004:16686
      - 20005:6831/udp
  api:
    build: .
    environment:
      DATABASE_URL: postgres://loja:loja@host.docker.internal:20000/loja
      REDIS_URL: redis://localhost:\${REDIS_PORT:-20009}
      INTERNAL: http://collector:4317
    ports:
      - 127.0.0.1:20006:3333
      - target: 9229
      - 20007:8080
`,
    });
  });

  test('[YAML-BUS-U06] a compose without name gets the name of the project at the end', () => {
    expect(
      new YamlAdapter().rewrite('services:\n  db:\n    container_name: db\n    image: postgres\n', {
        project: 'sandbox-loja-t1',
        ports: [],
        moves: {},
      }),
    ).toStrictEqual({
      ok: true,
      value: 'services:\n  db:\n    image: postgres\nname: sandbox-loja-t1\n',
    });
  });

  test('[YAML-BUS-U07] a text that is not YAML is not rewritten', () => {
    expect(
      new YamlAdapter().rewrite('services:\n  a: [\n', { project: 'x', ports: [], moves: {} }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-compose',
        message:
          'O compose não é um YAML válido: Flow sequence in block collection must be sufficiently indented and end with a ] at line 3, column 1:\n\n  a: [\n\n^\n',
      },
    });
  });

  test('[YAML-BUS-U08] each service comes with the services it depends on, in the short and in the long form', () => {
    expect(
      new YamlAdapter().inspect(
        'services:\n  db:\n    image: postgres\n  worker:\n    depends_on: [db]\n  api:\n    depends_on:\n      db:\n        condition: service_healthy\n      worker:\n        condition: service_started\n',
      ),
    ).toStrictEqual({
      ok: true,
      value: {
        name: null,
        published: [],
        services: [
          { name: 'db', needs: [] },
          { name: 'worker', needs: ['db'] },
          { name: 'api', needs: ['db', 'worker'] },
        ],
      },
    });
  });

  test('[YAML-BUS-U09] the services turned off get a profile nobody turns on, in place of the ones they had', () => {
    expect(
      new YamlAdapter().rewrite(
        'services:\n  db:\n    image: postgres\n  inference:\n    image: model\n  debug:\n    image: tools\n    profiles: [debug]\n',
        { project: 'loja-t1', ports: [], moves: {}, off: ['inference', 'debug'] },
      ),
    ).toStrictEqual({
      ok: true,
      value:
        'services:\n  db:\n    image: postgres\n  inference:\n    image: model\n    profiles:\n      - verbo-desligado\n  debug:\n    image: tools\n    profiles:\n      - verbo-desligado\nname: loja-t1\n',
    });
  });
});
