import assert from 'node:assert/strict'
import test from 'node:test'
import {
  generateSessionKey,
  inboundToPublish,
  open,
  seal,
} from './bridge-envelope.mjs'

const event = {
  seq: 2,
  id: 'e2',
  ts: '2026-08-13T00:00:00.000Z',
  sessionId: 'sess-1',
  type: 'message.agent',
  source: 'agent',
  payload: { text: 'secret answer' },
}

test('seal then open recovers the event', () => {
  const key = generateSessionKey()
  const envelope = seal(key, event)
  assert.equal(envelope.kind, 'opentavi.bridge')
  assert.equal(envelope.sessionId, 'sess-1')
  assert.ok(!JSON.stringify(envelope).includes('secret answer'))
  assert.deepEqual(open(key, envelope), event)
})

test('tampered routing or ciphertext fails open', () => {
  const key = generateSessionKey()
  const envelope = seal(key, event)
  assert.throws(() => open(key, { ...envelope, sessionId: 'other' }))
  assert.throws(() => open(key, { ...envelope, enc: envelope.enc.replace(/.$/, 'A') }))
  const other = generateSessionKey()
  assert.throws(() => open({ ...other, kid: key.kid }, envelope))
})

test('refuses to seal message.delta', () => {
  const key = generateSessionKey()
  assert.throws(
    () => seal(key, { ...event, type: 'message.delta' }),
    /non-durable/,
  )
})

test('inbound maps user message and permission.resolved only', () => {
  assert.deepEqual(inboundToPublish('s1', { intent: 'message.user', text: 'go' }), {
    sessionId: 's1',
    type: 'message.user',
    source: 'user',
    payload: { text: 'go' },
  })
  const granted = inboundToPublish('s1', {
    intent: 'permission.resolved',
    decision: 'allow',
    requestId: 'p1',
    causeSeq: 4,
  })
  assert.equal(granted.type, 'permission.granted')
  assert.equal(granted.causeSeq, 4)
  assert.throws(() => inboundToPublish('s1', { intent: 'tool.started' }))
  assert.throws(() => inboundToPublish('s1', { intent: 'session.started' }))
})
