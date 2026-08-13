import {
  acceptedContent,
  inputRequired,
  McpServer
} from '@modelcontextprotocol/server';
import type { CallToolResult, InputRequiredResult } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';

const confirmationSchema = z.object({
  confirm: z.boolean().meta({ title: 'Confirm the echo' })
});

/**
 * Stateless factory: one fresh instance per stdio connection / HTTP request.
 * No session, no initialize. Tools and resources are registered every time.
 */
export function createServer(): McpServer {
  const server = new McpServer({
    name: 'opentavi-minimal',
    version: '0.1.0'
  });

  server.registerTool(
    'echo',
    {
      description: 'Echo a string back. Stateless, no confirmation.',
      inputSchema: z.object({
        text: z.string().describe('Text to echo')
      })
    },
    async ({ text }) => ({
      content: [{ type: 'text', text: `echo: ${text}` }]
    })
  );

  server.registerTool(
    'confirm-echo',
    {
      description:
        'Echo after an MRTR confirmation. First call returns input_required; retry with inputResponses.',
      inputSchema: z.object({
        text: z.string().describe('Text to echo after confirmation')
      })
    },
    async ({ text }, ctx): Promise<CallToolResult | InputRequiredResult> => {
      const confirmed = acceptedContent(
        ctx.mcpReq.inputResponses,
        'confirm',
        confirmationSchema
      );
      if (confirmed?.confirm !== true) {
        return inputRequired({
          inputRequests: {
            confirm: inputRequired.elicit({
              message: `Echo ${JSON.stringify(text)}?`,
              requestedSchema: confirmationSchema
            })
          }
        });
      }
      return {
        content: [{ type: 'text', text: `confirmed-echo: ${text}` }]
      };
    }
  );

  server.registerResource(
    'about',
    'notes://about',
    {
      title: 'About this spike',
      description: 'One-page identity for the OpenTavi MCP 2026-07-28 spike',
      mimeType: 'text/plain'
    },
    async uri => ({
      contents: [
        {
          uri: uri.href,
          text: 'OpenTavi minimal MCP server. Protocol 2026-07-28. No session id.'
        }
      ]
    })
  );

  return server;
}
