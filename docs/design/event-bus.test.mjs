import assert from 'node:assert/strict'
import test from 'node:test'
import { createEventBus, isDurable, isEnvelope, redactPayload } from './event-bus.mjs'

test('message.delta is not durable', () => {
  assert.equal(isDurable('message.delta'), false)
  assert.equal(isDurable('message.user'), true)
})

test('publish assigns seq/id/ts and get returns durable events', () => {
  const bus = createEventBus()
  const started = bus.publish({
    sessionId: 's1',
    type: 'session.started',
    source: 'system',
    payload: { reason: 'create' },
  })
  assert.equal(started.seq, 1)
  assert.equal(typeof started.id, 'string')
  assert.ok(started.ts.includes('T'))
  assert.deepEqual(bus.get('s1', 1), started)
  assert.equal(bus.get('s1', 99), undefined)
})

test('subscribe replays after fromSeq then follows live; unsubscribe stops', () => {
  const bus = createEventBus()
  bus.publish({ sessionId: 's1', type: 'session.started', source: 'system', payload: { reason: 'create' } })
  bus.publish({ sessionId: 's1', type: 'message.user', source: 'user', payload: { text: 'hi' } })

  const seen = []
  const stop = bus.subscribe('s1', 1, (e) => seen.push(e.type))
  bus.publish({ sessionId: 's1', type: 'message.agent', source: 'agent', payload: { text: 'yo' } })
  stop()
  bus.publish({ sessionId: 's1', type: 'session.ended', source: 'system', payload: {} })

  assert.deepEqual(seen, ['message.user', 'message.agent'])
})

test('message.delta is live-only and does not consume seq', () => {
  const bus = createEventBus()
  bus.publish({ sessionId: 's1', type: 'session.started', source: 'system', payload: { reason: 'create' } })
  const live = []
  bus.subscribe('s1', 0, (e) => live.push(e.type))
  const delta = bus.publish({
    sessionId: 's1',
    type: 'message.delta',
    source: 'agent',
    payload: { text: 'Hel' },
  })
  assert.equal(delta.seq, 1)
  assert.equal(bus.get('s1', 1).type, 'session.started')
  const next = bus.publish({
    sessionId: 's1',
    type: 'message.agent',
    source: 'agent',
    payload: { text: 'Hello' },
  })
  assert.equal(next.seq, 2)
  assert.deepEqual(live, ['session.started', 'message.delta', 'message.agent'])

  const replay = []
  bus.subscribe('s1', 0, (e) => replay.push(e.type))
  assert.deepEqual(replay, ['session.started', 'message.agent'])
})

test('remote inject uses the same publish path', () => {
  const bus = createEventBus()
  bus.publish({ sessionId: 's1', type: 'permission.requested', source: 'environment', payload: { toolName: 'bash' } })
  const granted = bus.publish({
    sessionId: 's1',
    type: 'permission.granted',
    source: 'user',
    causeSeq: 1,
    payload: { requestId: 'p1', decision: 'allow' },
  })
  const cancel = bus.publish({ sessionId: 's1', type: 'session.cancel', source: 'user', payload: {} })
  assert.equal(granted.causeSeq, 1)
  assert.equal(bus.get('s1', granted.seq).type, 'permission.granted')
  assert.equal(cancel.type, 'session.cancel')
})

test('secret keys are redacted; e2e envelope is left intact', () => {
  const hidden = redactPayload({
    apiKey: 'sk-live',
    nested: { token: 'abc', path: '/tmp/x' },
  })
  assert.equal(hidden.apiKey, '<secret_hidden>')
  assert.equal(hidden.nested.token, '<secret_hidden>')
  assert.equal(hidden.nested.path, '/tmp/x')

  const envelope = { enc: 'cipher-bytes', kid: 'device-1' }
  assert.equal(isEnvelope(envelope), true)
  assert.deepEqual(redactPayload(envelope), envelope)

  const bus = createEventBus()
  const event = bus.publish({
    sessionId: 's1',
    type: 'error',
    source: 'environment',
    payload: { apiKey: 'sk-live', detail: envelope },
  })
  assert.equal(event.payload.apiKey, '<secret_hidden>')
  assert.deepEqual(event.payload.detail, envelope)
})

test('sessions isolate seq spaces', () => {
  const bus = createEventBus()
  const a = bus.publish({ sessionId: 'a', type: 'session.started', source: 'system', payload: { reason: 'create' } })
  const b = bus.publish({ sessionId: 'b', type: 'session.started', source: 'system', payload: { reason: 'fork', parentId: 'a' } })
  assert.equal(a.seq, 1)
  assert.equal(b.seq, 1)
  assert.equal(bus.get('a', 1).payload.reason, 'create')
  assert.equal(bus.get('b', 1).payload.parentId, 'a')
})

test('unknown type or caller-supplied seq is rejected', () => {
  const bus = createEventBus()
  assert.throws(
    () => bus.publish({ sessionId: 's1', type: 'nope', source: 'user', payload: {} }),
    /unknown event type/,
  )
  assert.throws(
    () =>
      bus.publish({
        sessionId: 's1',
        type: 'error',
        source: 'system',
        seq: 7,
        payload: {},
      }),
    /seq is assigned/,
  )
})
