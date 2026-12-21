// Phase 3: Cloudflare Durable Object Realtime WebSocket Hub + Strong-Consistency Invoice Lock
import type { RealtimeBroadcastEvent, WorkerEnv, WorkerExecutionContext } from './types.ts';

interface HibernatableWebSocket extends WebSocket {
  accept?(): void;
  serializeAttachment?(data: unknown): void;
  deserializeAttachment?(): unknown;
}

interface DurableObjectStateLike {
  acceptWebSocket?(ws: WebSocket, tags?: string[]): void;
  getWebSockets?(tag?: string): WebSocket[];
  setWebSocketAutoResponse?(pair: unknown): void;
  storage?: {
    get<T = unknown>(key: string): Promise<T | undefined>;
    put(key: string, value: unknown): Promise<void>;
    delete(key: string): Promise<boolean>;
  };
}

interface WebSocketPairCtor {
  new (): { 0: WebSocket; 1: HibernatableWebSocket };
}

export class NhanTriRealtimeHub {
  private readonly state: DurableObjectStateLike;
  private readonly recentEvents: RealtimeBroadcastEvent[] = [];
  private readonly invoiceLocks = new Map<string, { holder: string; expiresAt: number }>();

  constructor(state: DurableObjectStateLike, _env: WorkerEnv) {
    this.state = state;
    // Handle idle 'ping' heartbeats directly at the Cloudflare Edge without waking the hibernated DO
    const PairCtor = (
      globalThis as unknown as {
        WebSocketRequestResponsePair?: new (req: string, res: string) => unknown;
      }
    ).WebSocketRequestResponsePair;
    if (typeof this.state.setWebSocketAutoResponse === 'function' && PairCtor) {
      try {
        this.state.setWebSocketAutoResponse(new PairCtor('ping', '{"kind":"PONG"}'));
      } catch {
        // Non-fatal in non-hibernating preview runtimes
      }
    }
  }

  private getSockets(): WebSocket[] {
    if (typeof this.state.getWebSockets === 'function') {
      return this.state.getWebSockets();
    }
    return [];
  }

  private pruneExpiredLocks(): void {
    const now = Date.now();
    for (const [k, v] of this.invoiceLocks.entries()) {
      if (v.expiresAt <= now) this.invoiceLocks.delete(k);
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // 1. WebSocket Upgrade (Hibernation API)
    if (url.pathname === '/ws') {
      const upgrade = request.headers.get('Upgrade') || '';
      if (upgrade.toLowerCase() !== 'websocket') {
        return new Response('Expected WebSocket upgrade', { status: 426 });
      }

      const PairCtor = (globalThis as unknown as { WebSocketPair?: WebSocketPairCtor }).WebSocketPair;
      if (!PairCtor) {
        return new Response('WebSocketPair not available in this runtime', { status: 501 });
      }

      const pair = new PairCtor();
      const client = pair[0];
      const server = pair[1];
      const channel = (url.searchParams.get('channel') || 'all').slice(0, 32);

      if (typeof this.state.acceptWebSocket === 'function') {
        this.state.acceptWebSocket(server, [channel]);
      } else if (typeof server.accept === 'function') {
        server.accept();
      }

      if (typeof server.serializeAttachment === 'function') {
        server.serializeAttachment({ channel, connectedAt: new Date().toISOString() });
      }

      try {
        server.send(
          JSON.stringify({
            kind: 'CONNECTED',
            channel,
            activeConnections: this.getSockets().length,
            recentEvents: this.recentEvents.slice(0, 8),
            timestamp: new Date().toISOString(),
          }),
        );
      } catch {
        // Ignore initial welcome send error
      }

      return new Response(null, {
        status: 101,
        webSocket: client,
      } as ResponseInit & { webSocket: WebSocket });
    }

    // 2. Broadcast Realtime Event to all connected staff/parent/student sockets
    if (url.pathname === '/broadcast' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as Partial<RealtimeBroadcastEvent>;
      const event: RealtimeBroadcastEvent = {
        id: body.id || `evt_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
        channel: body.channel || 'system',
        type: String(body.type || 'STATE_UPDATED'),
        title: String(body.title || 'Hệ thống vừa cập nhật dữ liệu mới'),
        detail: body.detail ? String(body.detail).slice(0, 260) : undefined,
        actor: body.actor ? String(body.actor).slice(0, 80) : undefined,
        stateVersion: typeof body.stateVersion === 'number' ? body.stateVersion : undefined,
        timestamp: body.timestamp || new Date().toISOString(),
      };

      this.recentEvents.unshift(event);
      if (this.recentEvents.length > 30) {
        this.recentEvents.length = 30;
      }

      const serialized = JSON.stringify({ kind: 'EVENT', event });
      let delivered = 0;
      for (const ws of this.getSockets()) {
        try {
          ws.send(serialized);
          delivered += 1;
        } catch {
          try {
            ws.close(1011, 'Closed stale socket');
          } catch {
            // ignore
          }
        }
      }

      return new Response(
        JSON.stringify({
          ok: true,
          delivered,
          activeConnections: this.getSockets().length,
          event,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
      );
    }

    // 3. Strong-Consistency VietQR Invoice Lock (single-threaded DO guarantee)
    if (url.pathname === '/lock-invoice' && request.method === 'POST') {
      this.pruneExpiredLocks();
      const body = (await request.json().catch(() => ({}))) as {
        invoiceId?: string;
        holder?: string;
        ttlMs?: number;
        release?: boolean;
      };
      const invoiceId = String(body.invoiceId || '').trim();
      const holder = String(body.holder || 'staff').trim().slice(0, 80);
      if (!invoiceId) {
        return new Response(JSON.stringify({ acquired: false, error: 'Thiếu invoiceId' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      }

      if (body.release) {
        this.invoiceLocks.delete(invoiceId);
        return new Response(JSON.stringify({ released: true, invoiceId }), {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      }

      const existing = this.invoiceLocks.get(invoiceId);
      if (existing && existing.expiresAt > Date.now() && existing.holder !== holder) {
        return new Response(
          JSON.stringify({
            acquired: false,
            lockedBy: existing.holder,
            expiresAt: new Date(existing.expiresAt).toISOString(),
            error: `Hóa đơn ${invoiceId} đang được xử lý bởi ${existing.holder}. Vui lòng đợi vài giây.`,
          }),
          { status: 409, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
        );
      }

      const ttlMs = Math.min(60_000, Math.max(3000, Number(body.ttlMs || 15_000)));
      const expiresAt = Date.now() + ttlMs;
      this.invoiceLocks.set(invoiceId, { holder, expiresAt });
      return new Response(
        JSON.stringify({
          acquired: true,
          invoiceId,
          holder,
          expiresAt: new Date(expiresAt).toISOString(),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
      );
    }

    // 4. Stats
    if (url.pathname === '/stats') {
      this.pruneExpiredLocks();
      return new Response(
        JSON.stringify({
          mode: 'DURABLE_OBJECT_HIBERNATION',
          activeConnections: this.getSockets().length,
          recentEventsCount: this.recentEvents.length,
          recentEvents: this.recentEvents.slice(0, 12),
          activeInvoiceLocks: this.invoiceLocks.size,
          timestamp: new Date().toISOString(),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
      );
    }

    return new Response('Not Found', { status: 404 });
  }

  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    try {
      const text = typeof message === 'string' ? message : new TextDecoder().decode(message);
      if (text === 'ping' || text.includes('"ping"')) {
        ws.send(JSON.stringify({ kind: 'PONG', timestamp: new Date().toISOString() }));
      }
    } catch {
      // Ignore malformed client heartbeat
    }
  }

  webSocketClose(ws: WebSocket, code: number, reason: string): void {
    try {
      ws.close(code, reason);
    } catch {
      // ignore
    }
  }

  webSocketError(ws: WebSocket): void {
    try {
      ws.close(1011, 'WebSocket transport error');
    } catch {
      // ignore
    }
  }
}

export function getRealtimeHubStub(env: WorkerEnv) {
  if (!env.REALTIME_HUB) return null;
  const id = env.REALTIME_HUB.idFromName('nhantri-global-hub');
  return env.REALTIME_HUB.get(id);
}

export function publishRealtimeEvent(
  env: WorkerEnv,
  event: Omit<RealtimeBroadcastEvent, 'id' | 'timestamp'>,
  ctx?: WorkerExecutionContext,
): void {
  const stub = getRealtimeHubStub(env);
  if (!stub) return;
  const payload: RealtimeBroadcastEvent = {
    ...event,
    id: `evt_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
    timestamp: new Date().toISOString(),
  };
  const task = stub
    .fetch('https://realtime.internal/broadcast', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    .catch(() => null);
  if (ctx?.waitUntil) {
    ctx.waitUntil(task);
  }
}

export async function acquireInvoiceLock(
  env: WorkerEnv,
  invoiceId: string,
  holder: string,
): Promise<{ acquired: boolean; error?: string }> {
  const stub = getRealtimeHubStub(env);
  if (!stub) return { acquired: true };
  try {
    const res = await stub.fetch('https://realtime.internal/lock-invoice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invoiceId, holder, ttlMs: 15_000 }),
    });
    const data = (await res.json()) as { acquired?: boolean; error?: string };
    return { acquired: Boolean(data.acquired), error: data.error };
  } catch {
    return { acquired: true };
  }
}

export async function releaseInvoiceLock(env: WorkerEnv, invoiceId: string): Promise<void> {
  const stub = getRealtimeHubStub(env);
  if (!stub) return;
  try {
    await stub.fetch('https://realtime.internal/lock-invoice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invoiceId, release: true }),
    });
  } catch {
    // non-blocking
  }
}
