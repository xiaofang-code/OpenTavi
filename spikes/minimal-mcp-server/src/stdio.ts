import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createServer } from './server.ts';

void serveStdio(createServer);
console.error('opentavi-minimal MCP server running on stdio (2026-07-28)');
