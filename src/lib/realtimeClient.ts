// Phase 3: Durable Objects WebSocket Realtime Client with Graceful Standby & Exponential Backoff

export interface LiveRealtimeEvent {
  id: string;
  channel: 'attendance' | 'tuition' | 'community' | 'notifications' | 'system';
  type: string;
  title: string;
  detail?: string;
  actor?: string;
  stateVersion?: number;
  timestamp: string;
}

export type RealtimeConnectionState = 'IDLE' | 'CONNECTING' | 'CONNECTED' | 'STANDBY';

type EventListener = (event: LiveRealtimeEvent) => void;
type StateListener = (state: RealtimeConnectionState) => void;

const eventListeners = new Set<EventListener>();
const stateListeners = new Set<StateListener>();

let socket: WebSocket | null = null;
let connectionState: RealtimeConnectionState = 'IDLE';
let reconnectTimer: number | null = null;
let heartbeatTimer: number | null = null;
let retryCount = 0;
let manuallyStopped = false;

function setConnectionState(next: RealtimeConnectionState): void {
  if (connectionState === next) return;
  connectionState = next;
  for (const fn of stateListeners) {
    try {
      fn(next);
    } catch {
      // ignore listener errors
    }
  }
}

function emitEvent(event: LiveRealtimeEvent): void {
  for (const fn of eventListeners) {
    try {
      fn(event);
    } catch {
      // ignore listener errors
    }
  }
}

export function getRealtimeConnectionState(): RealtimeConnectionState {
  return connectionState;
}

export function subscribeRealtimeEvents(listener: EventListener): () => void {
  eventListeners.add(listener);
  return () => {
    eventListeners.delete(listener);
  };
}

export function subscribeRealtimeState(listener: StateListener): () => void {
  stateListeners.add(listener);
  listener(connectionState);
  return () => {
    stateListeners.delete(listener);
  };
}

export function stopRealtimeConnection(): void {
  manuallyStopped = true;
  if (reconnectTimer !== null) {
    window.clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (heartbeatTimer !== null) {
    window.clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (socket) {
    try {
      socket.close(1000, 'Client disconnect');
    } catch {
      // ignore
    }
    socket = null;
  }
  setConnectionState('IDLE');
}

export function startRealtimeConnection(channel = 'all'): void {
  if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
    return;
  }
  // Skip opening WS in local Vite dev server (Durable Objects run on Cloudflare Workers production)
  const host = window.location.hostname.toLowerCase();
  const isCloudflareProd =
    host === 'daythemnhantri.com' ||
    host === 'www.daythemnhantri.com' ||
    host.endsWith('.workers.dev') ||
    host.endsWith('.pages.dev');
  if (!isCloudflareProd) {
    setConnectionState('STANDBY');
    return;
  }

  manuallyStopped = false;
  setConnectionState('CONNECTING');

  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${proto}//${window.location.host}/api/v1/realtime/ws?channel=${encodeURIComponent(channel)}`;

  try {
    const ws = new WebSocket(wsUrl);
    socket = ws;

    ws.onopen = () => {
      retryCount = 0;
      setConnectionState('CONNECTED');
      if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
      heartbeatTimer = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send('ping');
        }
      }, 30_000);
    };

    ws.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(String(msg.data)) as {
          kind?: string;
          event?: LiveRealtimeEvent;
        };
        if (parsed.kind === 'EVENT' && parsed.event) {
          emitEvent(parsed.event);
        }
      } catch {
        // ignore non-JSON messages
      }
    };

    ws.onclose = () => {
      socket = null;
      if (heartbeatTimer !== null) {
        window.clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      if (manuallyStopped) return;
      retryCount += 1;
      if (retryCount > 5) {
        setConnectionState('STANDBY');
        return;
      }
      setConnectionState('STANDBY');
      const delay = Math.min(30_000, 1500 * Math.pow(2, retryCount - 1));
      reconnectTimer = window.setTimeout(() => {
        startRealtimeConnection(channel);
      }, delay);
    };

    ws.onerror = () => {
      // Closed handler manages graceful backoff
    };
  } catch {
    setConnectionState('STANDBY');
  }
}
