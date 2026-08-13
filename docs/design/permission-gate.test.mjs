import assert from 'node:assert/strict'
import test from 'node:test'
import { createEventBus } from './event-bus.mjs'
import {
  classifyTool,
  createPermissionGate,
} from './permission-gate.mjs'

test('classifies builtins and never drops MCP write tools', () => {
  assert.equal(classifyTool('read').risk, 'low')
  assert.equal(classifyTool('write').risk, 'high')
  assert.equal(classifyTool('bash').kind, 'exec')
  assert.equal(classifyTool('mcp:fs/read').kind, 'mcp_read')
  assert.equal(classifyTool('mcp:github/create_issue').risk, 'high')
  assert.equal(classifyTool('mcp:slack/post_message').kind, 'mcp_write')
  assert.equal(classifyTool('mcp:unknown/do_it').risk, 'high')
})

test('confirm_risky auto-allows read and hangs on write / bash / mcp write', async () => {
  const gate = createPermissionGate({ policy: 'confirm_risky', timeoutMs: 60_000 })
  assert.equal(await gate.request({ id: 'r1', sessionId: 's', toolName: 'read', args: { path: 'a.txt' } }), 'allow')

  const writeP = gate.request({ id: 'r2', sessionId: 's', toolName: 'write', args: { path: 'a.txt' } })
  const mcpP = gate.request({ id: 'r3', sessionId: 's', toolName: 'mcp:github/create_issue', args: {} })
  assert.equal(gate.getPending().length, 2)
  gate.resolve('r2', 'allow')
  gate.resolve('r3', 'deny')
  assert.equal(await writeP, 'allow')
  assert.equal(await mcpP, 'deny')
})

test('allow_session remembers tool for this session only', async () => {
  const gate = createPermissionGate({ timeoutMs: 60_000 })
  const first = gate.request({ id: 'a', sessionId: 's1', toolName: 'bash', args: { command: 'ls' } })
  gate.resolve('a', 'allow_session')
  assert.equal(await first, 'allow_session')
  assert.equal(await gate.request({ id: 'b', sessionId: 's1', toolName: 'bash', args: { command: 'pwd' } }), 'allow_session')

  const other = gate.request({ id: 'c', sessionId: 's2', toolName: 'bash', args: { command: 'ls' } })
  assert.equal(gate.getPending().some((p) => p.id === 'c'), true)
  gate.resolve('c', 'deny')
  assert.equal(await other, 'deny')
})

test('timeout denies and emits permission.timed_out', async () => {
  let t = 1_000
  const bus = createEventBus()
  const types = []
  bus.subscribe('s', 0, (e) => types.push(e.type))
  const gate = createPermissionGate({ bus, timeoutMs: 50, now: () => t })
  const p = gate.request({ id: 't1', sessionId: 's', toolName: 'write', args: { path: 'x' } })
  t = 1_200
  // fire the scheduled timer by waiting the real 50ms; now() is already past expiresAt
  assert.equal(await p, 'deny')
  assert.ok(types.includes('permission.requested'))
  assert.ok(types.includes('permission.timed_out'))
})

test('restore expires old records and keeps live ones resolvable', async () => {
  const now = () => 10_000
  const gate = createPermissionGate({ timeoutMs: 1_000, now })
  gate.restore([
    { req: { id: 'old', sessionId: 's', toolName: 'write', args: {} }, expiresAt: 9_000 },
    { req: { id: 'live', sessionId: 's', toolName: 'bash', args: {} }, expiresAt: 12_000 },
  ])
  const old = gate.request({ id: 'old', sessionId: 's', toolName: 'write', args: {} })
  assert.equal(await old, 'deny')
  const live = gate.request({ id: 'live', sessionId: 's', toolName: 'bash', args: {} })
  gate.resolve('live', 'allow')
  assert.equal(await live, 'allow')
})

test('always still publishes granted and there is no skip flag', async () => {
  const bus = createEventBus()
  const events = []
  bus.subscribe('s', 0, (e) => events.push(e))
  const gate = createPermissionGate({ policy: 'always', bus })
  assert.equal(await gate.request({ id: 'z', sessionId: 's', toolName: 'bash', args: { command: 'rm -rf /' } }), 'allow')
  await Promise.resolve()
  assert.equal(events.some((e) => e.type === 'permission.granted' && e.payload.automatic), true)
  assert.equal(Object.hasOwn(gate, 'skip'), false)
  assert.equal(Object.hasOwn(gate, 'dangerouslySkip'), false)
})
