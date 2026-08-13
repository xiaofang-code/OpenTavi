/**
 * In-process EventBus. Spec: docs/design/event-bus.md
 * Contract: docs/adr/002-modules.md §8
 */
import { randomUUID } from 'node:crypto'

export const EVENT_TYPES = [
  'session.started',
  'session.ended',
  'message.user',
  'message.agent',
  'message.delta',
  'tool.started',
  'tool.updated',
  'tool.completed',
  'tool.failed',
  'permission.requested',
  'permission.granted',
  'permission.denied',
  'permission.timed_out',
  'session.cancel',
  'error',
]

const TYPE_SET = new Set(EVENT_TYPES)
const SOURCES = new Set(['user', 'agent', 'environment', 'system'])
const SECRET_KEYS = new Set([
  'token',
  'apikey',
  'api_key',
  'password',
  'secret',
  'authorization',
  'privatekey',
  'private_key',
  'accesskey',
  'access_key',
])

export function isDurable(type) {
  return type !== 'message.delta'
}

export function isEnvelope(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    typeof value.enc === 'string' &&
    typeof value.kid === 'string'
  )
}

export function redactPayload(value) {
  if (isEnvelope(value)) return value
  if (Array.isArray(value)) return value.map(redactPayload)
  if (value && typeof value === 'object') {
    const out = {}
    for (const [key, child] of Object.entries(value)) {
      if (SECRET_KEYS.has(key.toLowerCase())) out[key] = '<secret_hidden>'
      else out[key] = redactPayload(child)
    }
    return out
  }
  return value
}

export function createEventBus() {
  /** @type {Map<string, BusEvent[]>} */
  const logs = new Map()
  /** @type {Map<string, Set<(e: object) => void>>} */
  const listeners = new Map()

  function logOf(sessionId) {
    let log = logs.get(sessionId)
    if (!log) {
      log = []
      logs.set(sessionId, log)
    }
    return log
  }

  function lastSeq(sessionId) {
    const log = logs.get(sessionId)
    if (!log || log.length === 0) return 0
    return log[log.length - 1].seq
  }

  function emit(sessionId, event) {
    const set = listeners.get(sessionId)
    if (!set) return
    for (const cb of set) {
      try {
        cb(event)
      } catch {
        // one subscriber must not break the bus
      }
    }
  }

  return {
    publish(input) {
      if (!input || typeof input !== 'object') throw new Error('event required')
      if (!input.sessionId) throw new Error('sessionId required')
      if (!TYPE_SET.has(input.type)) throw new Error(`unknown event type: ${input.type}`)
      if (!SOURCES.has(input.source)) throw new Error(`unknown event source: ${input.source}`)
      if ('seq' in input && input.seq != null) throw new Error('seq is assigned by the bus')

      const payload = redactPayload(input.payload)
      const event = {
        seq: isDurable(input.type) ? lastSeq(input.sessionId) + 1 : lastSeq(input.sessionId),
        id: input.id ?? randomUUID(),
        ts: new Date().toISOString(),
        sessionId: input.sessionId,
        type: input.type,
        source: input.source,
        payload,
      }
      if (input.causeSeq != null) event.causeSeq = input.causeSeq

      if (isDurable(input.type)) logOf(input.sessionId).push(event)
      emit(input.sessionId, event)
      return event
    },

    subscribe(sessionId, fromSeq, cb) {
      if (typeof cb !== 'function') throw new Error('callback required')
      const cursor = fromSeq < 0 ? 0 : fromSeq
      for (const event of logOf(sessionId)) {
        if (event.seq > cursor) cb(event)
      }
      let set = listeners.get(sessionId)
      if (!set) {
        set = new Set()
        listeners.set(sessionId, set)
      }
      set.add(cb)
      return () => {
        set.delete(cb)
        if (set.size === 0) listeners.delete(sessionId)
      }
    },

    get(sessionId, seq) {
      return logOf(sessionId).find((event) => event.seq === seq)
    },
  }
}
