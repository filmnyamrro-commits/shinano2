import type {
  ClientToServerMessage,
  OnlineInputPayload,
  ServerToClientMessage,
} from '../types/online';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected';

export function getRoomCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = new URLSearchParams(window.location.search).get('room');
    if (!raw) return null;
    const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    return cleaned.length >= 4 && cleaned.length <= 8 ? cleaned : null;
  } catch {
    return null;
  }
}

export function buildInviteUrl(roomCode: string): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  url.searchParams.set('room', roomCode);
  return url.toString();
}

export class OnlineMatchClient {
  private ws: WebSocket | null = null;
  private status: ConnectionStatus = 'disconnected';
  private messageHandlers = new Set<(msg: ServerToClientMessage) => void>();
  private statusHandlers = new Set<(status: ConnectionStatus) => void>();
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private shouldStayConnected = false;

  private lastSession: {
    roomCode: string;
    playerId: string;
    token: string;
  } | null = null;

  private lastInputSent: OnlineInputPayload | null = null;
  private lastInputSentMs = 0;

  public getStatus(): ConnectionStatus {
    return this.status;
  }

  public setActiveSession(roomCode: string | null, playerId: string | null, token: string | null): void {
    if (roomCode && playerId && token) {
      this.lastSession = { roomCode, playerId, token };
    } else {
      this.lastSession = null;
    }
  }

  public onMessage(handler: (msg: ServerToClientMessage) => void): () => void {
    this.messageHandlers.add(handler);
    return () => {
      this.messageHandlers.delete(handler);
    };
  }

  public onStatusChange(handler: (status: ConnectionStatus) => void): () => void {
    this.statusHandlers.add(handler);
    handler(this.status);
    return () => {
      this.statusHandlers.delete(handler);
    };
  }

  private updateStatus(next: ConnectionStatus): void {
    if (this.status === next) return;
    this.status = next;
    for (const cb of this.statusHandlers) {
      cb(next);
    }
  }

  public connect(): void {
    if (typeof window === 'undefined') return;
    this.shouldStayConnected = true;

    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsProtocol}//${window.location.host}/ws`;

    this.updateStatus('connecting');
    const socket = new WebSocket(wsUrl);
    this.ws = socket;

    socket.onopen = () => {
      if (this.ws !== socket) return;
      this.reconnectAttempts = 0;
      this.updateStatus('connected');

      if (this.lastSession) {
        this.send({
          type: 'room:reconnect',
          roomCode: this.lastSession.roomCode,
          playerId: this.lastSession.playerId,
          token: this.lastSession.token,
        });
      } else {
        this.send({ type: 'lobby:list' });
      }
    };

    socket.onmessage = (event) => {
      if (typeof event.data !== 'string') return;
      try {
        const parsed = JSON.parse(event.data) as ServerToClientMessage;
        for (const handler of this.messageHandlers) {
          handler(parsed);
        }
      } catch {
        // Ignore malformed server payload
      }
    };

    socket.onerror = () => {
      // Closed handler triggers reconnect cleanly
    };

    socket.onclose = () => {
      if (this.ws === socket) {
        this.ws = null;
      }
      this.updateStatus('disconnected');
      if (this.shouldStayConnected) {
        this.scheduleReconnect();
      }
    };
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null || !this.shouldStayConnected) return;
    const delayMs = Math.min(5000, 900 * Math.pow(1.6, this.reconnectAttempts));
    this.reconnectAttempts += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.shouldStayConnected) {
        this.connect();
      }
    }, delayMs);
  }

  public disconnect(): void {
    this.shouldStayConnected = false;
    this.lastSession = null;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close(1000, 'Client disconnect');
      } catch {
        // Ignore close error
      }
      this.ws = null;
    }
    this.updateStatus('disconnected');
  }

  public send(msg: ClientToServerMessage): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    try {
      this.ws.send(JSON.stringify(msg));
      return true;
    } catch {
      return false;
    }
  }

  public sendInput(input: OnlineInputPayload, force = false): void {
    const now = performance.now();
    const prev = this.lastInputSent;
    const changed =
      !prev ||
      prev.accelerate !== input.accelerate ||
      prev.brake !== input.brake ||
      prev.jump !== input.jump ||
      prev.left !== input.left ||
      prev.right !== input.right;

    if (!force && !changed && now - this.lastInputSentMs < 140) {
      return;
    }

    if (this.send({ type: 'race:input', input })) {
      this.lastInputSent = { ...input };
      this.lastInputSentMs = now;
    }
  }

  public resetInputCache(): void {
    this.lastInputSent = null;
    this.lastInputSentMs = 0;
  }
}
