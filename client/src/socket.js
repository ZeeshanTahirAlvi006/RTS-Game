import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_API_URL?.replace('/api', '') || 'http://localhost:4000';

class SocketService {
  constructor() {
    this.socket = null;
    this.handlers = new Map();
  }

  connect(token) {
    if (this.socket) this.disconnect();

    this.socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket'],
    });

    this.socket.on('connect', () => {
      console.log('⚔️  Connected to battlefield as', this.socket.id);
    });

    this.socket.on('disconnect', () => {
      console.log('🛡️  Disconnected from battlefield');
    });

    this.socket.on('connect_error', (err) => {
      console.error('Connection error:', err.message);
    });

    // Re-register all handlers
    this.handlers.forEach((handler, event) => {
      this.socket.on(event, handler);
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  on(event, handler) {
    this.handlers.set(event, handler);
    if (this.socket) {
      this.socket.on(event, handler);
    }
  }

  off(event) {
    if (this.socket) {
      this.socket.off(event);
    }
    this.handlers.delete(event);
  }

  emit(event, data, ack) {
    if (!this.socket) {
      console.error('Socket not connected');
      return;
    }
    this.socket.emit(event, data, ack);
  }
}

export const socket = new SocketService();
