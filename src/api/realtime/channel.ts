import { Client, ReconnectionTimeMode, TickerStrategy } from '@stomp/stompjs'
import { getAccessToken } from '../auth'
import { baseUrl } from '../client'

export type RealtimeChannel = 'kitchen' | 'cashier' | 'manager'

function socketUrl() {
  const url = new URL(`${baseUrl}/ws`, window.location.href)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.href
}

/**
 * Listens for "something changed" messages. They carry no data: the screen loads it again through
 * the REST API. The client reconnects by itself, with a fresh token each time.
 */
export function openChannel(
  channel: RealtimeChannel,
  handlers: { onChange: () => void; onStatus: (connected: boolean) => void },
) {
  const client = new Client({
    brokerURL: socketUrl(),
    connectionTimeout: 10_000,
    reconnectDelay: 1000,
    maxReconnectDelay: 10_000,
    reconnectTimeMode: ReconnectionTimeMode.EXPONENTIAL,
    heartbeatIncoming: 10_000,
    heartbeatOutgoing: 10_000,
    // Browsers slow down page timers in a hidden tab, which would miss heartbeats.
    heartbeatStrategy: TickerStrategy.Worker,
    beforeConnect: async () => {
      // A failed refresh leaves the header empty; the server refuses it and the client retries.
      const token = await getAccessToken().catch(() => '')
      client.connectHeaders = { Authorization: `Bearer ${token}` }
    },
    onConnect: () => {
      client.subscribe(`/topic/${channel}`, handlers.onChange)
      handlers.onStatus(true)
    },
    onWebSocketClose: () => handlers.onStatus(false),
  })
  client.activate()
  return () => {
    void client.deactivate()
  }
}
