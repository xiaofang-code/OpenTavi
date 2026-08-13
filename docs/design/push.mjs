/**
 * Push planner + polling inbox + optional Web Push fan-out.
 * Spec: docs/design/push.md
 */

export const KIND = 'opentavi.push'
export const VERSION = 1

const TRIGGERS = {
  'permission.requested': 'decision',
  error: 'error',
  'session.ended': 'completed',
}

const COPY = {
  decision: {
    title: 'OpenTavi needs a decision',
    body: 'A session is waiting for permission.',
    focus: 'permission',
  },
  error: {
    title: 'OpenTavi ran into an error',
    body: 'A session reported an error.',
    focus: 'session',
  },
  completed: {
    title: 'OpenTavi session finished',
    body: 'A session has ended.',
    focus: 'session',
  },
}

export function createPushPlanner() {
  const seen = new Set()
  return {
    observe(event) {
      if (!event || typeof event !== 'object') return null
      const category = TRIGGERS[event.type]
      if (!category) return null
      if (event.eventId == null || !event.sessionId) return null
      const key = String(event.eventId)
      if (seen.has(key)) return null
      seen.add(key)
      return buildEnvelope(category, event.sessionId, event.eventId)
    },
  }
}

export function buildEnvelope(category, sessionId, eventId) {
  const copy = COPY[category]
  if (!copy) throw new Error(`unknown push category: ${category}`)
  return {
    v: VERSION,
    kind: KIND,
    category,
    sessionId,
    eventId,
    title: copy.title,
    body: copy.body,
    deepLink: `opentavi://session/${sessionId}?focus=${copy.focus}`,
  }
}

export function createPushInbox() {
  const items = []
  let nextId = 1
  return {
    enqueue(deviceId, envelope) {
      const item = {
        id: nextId++,
        deviceId,
        createdAt: Date.now(),
        envelope,
        acked: false,
      }
      items.push(item)
      return item
    },
    poll(deviceId, sinceId = 0) {
      const matched = items.filter(
        (item) => item.deviceId === deviceId && !item.acked && item.id > sinceId,
      )
      const last = matched[matched.length - 1]
      return { items: matched.map(publicItem), nextId: last ? last.id : sinceId }
    },
    ack(deviceId, ids) {
      const wanted = new Set(ids)
      let count = 0
      for (const item of items) {
        if (item.deviceId === deviceId && wanted.has(item.id) && !item.acked) {
          item.acked = true
          count++
        }
      }
      return count
    },
  }
}

function publicItem(item) {
  return {
    id: item.id,
    deviceId: item.deviceId,
    createdAt: item.createdAt,
    envelope: item.envelope,
  }
}

/**
 * Always write the inbox. Add web-push only when the device registered a subscription.
 */
export function fanOut(inbox, devices, envelope) {
  const deliveries = []
  for (const device of devices) {
    if (!device || device.revokedAt) continue
    inbox.enqueue(device.deviceId, envelope)
    const transports = ['inbox']
    if (device.webPush && device.webPush.endpoint) transports.push('web-push')
    deliveries.push({ deviceId: device.deviceId, transports })
  }
  return deliveries
}
