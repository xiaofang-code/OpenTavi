/**
 * Smoke: pin 2026-07-28, exercise stdio + Streamable HTTP, prove no session,
 * prove Mcp-Method / Mcp-Name, and walk one MRTR round-trip.
 */
import { createServer as createHttpServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { createMcpHandler } from '@modelcontextprotocol/server';
import {
  localhostHostValidation,
  localhostOriginValidation,
  toNodeHandler
} from '@modelcontextprotocol/node';
import { createServer } from '../src/server.ts';

const require = createRequire(import.meta.url);
const tsxCli = require.resolve('tsx/cli');
const here = path.dirname(fileURLToPath(import.meta.url));
const stdioEntry = path.join(here, '..', 'src', 'stdio.ts');

const PROTOCOL = '2026-07-28';
const failures: string[] = [];

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) {
    failures.push(msg);
    console.error(`FAIL  ${msg}`);
  } else {
    console.log(`ok    ${msg}`);
  }
}

function clientOptions() {
  return {
    versionNegotiation: { mode: { pin: PROTOCOL } as const },
    capabilities: { elicitation: { form: {} } }
  };
}

function attachElicitAccept(client: Client) {
  client.setRequestHandler('elicitation/create', async () => ({
    action: 'accept' as const,
    content: { confirm: true }
  }));
}

async function exerciseClient(label: string, client: Client) {
  const era = client.getProtocolEra();
  assert(era === 'modern', `${label}: protocol era is modern (got ${String(era)})`);

  const discover = client.getDiscoverResult();
  assert(discover != null, `${label}: getDiscoverResult() present (modern, no initialize)`);

  const { tools } = await client.listTools();
  const names = tools.map(t => t.name).sort();
  assert(names.includes('echo') && names.includes('confirm-echo'), `${label}: tools/list has echo + confirm-echo`);
  const listAny = tools as Array<Record<string, unknown>>;
  const hasCacheHints = listAny.some(t => 'ttlMs' in t || 'cacheScope' in t);
  console.log(`info  ${label}: tools/list cache fields sample keys=${Object.keys(tools[0] ?? {}).join(',')}`);
  if (!hasCacheHints) {
    console.log(`info  ${label}: ttlMs/cacheScope not on each tool; may live on the list result`);
  }

  const { resources } = await client.listResources();
  assert(
    resources.some(r => r.uri === 'notes://about'),
    `${label}: resources/list has notes://about`
  );

  const { contents } = await client.readResource({ uri: 'notes://about' });
  const about = contents[0];
  assert(
    about && 'text' in about && String(about.text).includes('2026-07-28'),
    `${label}: resources/read notes://about`
  );

  const echoed = await client.callTool({ name: 'echo', arguments: { text: 'ping' } });
  const echoText = JSON.stringify(echoed);
  assert(echoText.includes('echo: ping'), `${label}: tools/call echo`);

  const confirmed = await client.callTool({
    name: 'confirm-echo',
    arguments: { text: 'secret-note' }
  });
  const confirmedText = JSON.stringify(confirmed);
  assert(
    confirmedText.includes('confirmed-echo: secret-note'),
    `${label}: confirm-echo MRTR auto-retry via elicitation handler`
  );
}

async function runStdio(): Promise<void> {
  console.log('\n== stdio ==');
  const client = new Client({ name: 'smoke-stdio', version: '0.1.0' }, clientOptions());
  attachElicitAccept(client);
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [tsxCli, stdioEntry]
  });
  try {
    await client.connect(transport);
    await exerciseClient('stdio', client);
  } finally {
    await client.close();
  }
}

type HeaderLog = { method?: string; name?: string; session?: string; proto?: string };

async function runHttp(): Promise<void> {
  console.log('\n== streamable HTTP ==');
  const handler = createMcpHandler(createServer, { responseMode: 'json' });
  const nodeHandler = toNodeHandler(handler);
  const validateHost = localhostHostValidation();
  const validateOrigin = localhostOriginValidation();
  const seen: HeaderLog[] = [];

  const http = createHttpServer((req: IncomingMessage, res: ServerResponse) => {
    seen.push({
      method: header(req, 'mcp-method'),
      name: header(req, 'mcp-name'),
      session: header(req, 'mcp-session-id'),
      proto: header(req, 'mcp-protocol-version')
    });
    if (!validateHost(req, res) || !validateOrigin(req, res)) return;
    void nodeHandler(req, res);
  });

  await new Promise<void>(resolve => http.listen(0, '127.0.0.1', resolve));
  const addr = http.address();
  if (!addr || typeof addr === 'string') throw new Error('no listen address');
  const base = `http://127.0.0.1:${addr.port}/mcp`;

  try {
    const headerLog: HeaderLog[] = [];
    const transport = new StreamableHTTPClientTransport(new URL(base), {
      fetch: async (input, init) => {
        const headers = new Headers(init?.headers);
        headerLog.push({
          method: headers.get('mcp-method') ?? headers.get('Mcp-Method') ?? undefined,
          name: headers.get('mcp-name') ?? headers.get('Mcp-Name') ?? undefined,
          session: headers.get('mcp-session-id') ?? headers.get('Mcp-Session-Id') ?? undefined,
          proto:
            headers.get('mcp-protocol-version') ??
            headers.get('MCP-Protocol-Version') ??
            undefined
        });
        return fetch(input, init);
      }
    });

    const client = new Client({ name: 'smoke-http', version: '0.1.0' }, clientOptions());
    attachElicitAccept(client);
    await client.connect(transport);
    await exerciseClient('http', client);

    const toolCall = headerLog.find(h => h.method === 'tools/call');
    assert(toolCall != null, 'http: client sent Mcp-Method: tools/call');
    assert(toolCall?.name === 'echo' || headerLog.some(h => h.name === 'echo' || h.name === 'confirm-echo'),
      'http: client sent Mcp-Name for tools/call');
    assert(
      headerLog.every(h => !h.session),
      'http: client never sent Mcp-Session-Id'
    );
    assert(
      seen.every(h => !h.session),
      'http: server never saw Mcp-Session-Id'
    );
    assert(
      headerLog.some(h => h.proto === PROTOCOL || h.method === 'server/discover'),
      `http: client advertised protocol ${PROTOCOL} or used server/discover`
    );

    await rawMrtrAndHeaders(base);

    await client.close();
  } finally {
    await handler.close();
    await new Promise<void>((resolve, reject) =>
      http.close(err => (err ? reject(err) : resolve()))
    );
  }
}

function header(req: IncomingMessage, name: string): string | undefined {
  const raw = req.headers[name];
  if (Array.isArray(raw)) return raw[0];
  return raw;
}

function rpc(method: string, params: unknown, id: number, extraMeta: Record<string, unknown> = {}) {
  return {
    jsonrpc: '2.0',
    id,
    method,
    params: {
      ...((params as object) ?? {}),
      _meta: {
        'io.modelcontextprotocol/protocolVersion': PROTOCOL,
        'io.modelcontextprotocol/clientInfo': { name: 'smoke-raw', version: '0.1.0' },
        'io.modelcontextprotocol/clientCapabilities': {
          elicitation: { form: {} }
        },
        ...extraMeta
      }
    }
  };
}

async function rawMrtrAndHeaders(base: string): Promise<void> {
  console.log('\n== raw HTTP (headers + MRTR wire) ==');

  const discoverHeaders: Record<string, string> = {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    'mcp-protocol-version': PROTOCOL,
    'mcp-method': 'server/discover'
  };
  const discoverRes = await fetch(base, {
    method: 'POST',
    headers: discoverHeaders,
    body: JSON.stringify(rpc('server/discover', {}, 1))
  });
  assert(!discoverRes.headers.has('mcp-session-id'), 'raw: discover response has no Mcp-Session-Id');
  const discoverBody = (await discoverRes.json()) as { result?: { resultType?: string; serverInfo?: unknown } };
  assert(discoverRes.ok, `raw: server/discover HTTP ${discoverRes.status}`);
  assert(
    discoverBody.result != null,
    `raw: server/discover returned a result (${JSON.stringify(discoverBody).slice(0, 200)})`
  );

  const first = await fetch(base, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': PROTOCOL,
      'mcp-method': 'tools/call',
      'mcp-name': 'confirm-echo'
    },
    body: JSON.stringify(
      rpc('tools/call', { name: 'confirm-echo', arguments: { text: 'raw-mrtr' } }, 2)
    )
  });
  assert(!first.headers.has('mcp-session-id'), 'raw: tools/call #1 response has no Mcp-Session-Id');
  const firstBody = (await first.json()) as {
    result?: { resultType?: string; inputRequests?: unknown };
    error?: unknown;
  };
  assert(
    firstBody.result?.resultType === 'input_required',
    `raw: first confirm-echo is input_required (got ${JSON.stringify(firstBody).slice(0, 400)})`
  );
  assert(firstBody.result?.inputRequests != null, 'raw: input_required carries inputRequests');

  const retry = await fetch(base, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': PROTOCOL,
      'mcp-method': 'tools/call',
      'mcp-name': 'confirm-echo'
    },
    body: JSON.stringify(
      rpc(
        'tools/call',
        {
          name: 'confirm-echo',
          arguments: { text: 'raw-mrtr' },
          inputResponses: {
            confirm: { action: 'accept', content: { confirm: true } }
          }
        },
        3
      )
    )
  });
  const retryBody = (await retry.json()) as {
    result?: { resultType?: string; content?: Array<{ text?: string }> };
  };
  const retryText = JSON.stringify(retryBody);
  assert(
    retryBody.result?.resultType === 'complete' || retryText.includes('confirmed-echo: raw-mrtr'),
    `raw: retry with inputResponses completes (${retryText.slice(0, 400)})`
  );
}

async function main() {
  await runStdio();
  await runHttp();

  console.log('');
  if (failures.length) {
    console.error(`${failures.length} check(s) failed`);
    process.exit(1);
  }
  console.log('all checks passed');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
