import {
  BeforeApplicationShutdown,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { Server as HttpServer } from 'node:http';
import { Server, Socket } from 'socket.io';
import { API_PREFIX } from '../../config/api.config';
import { ENV } from '../../config/env.config';
import { ACCESS_COOKIE, readCookieHeader } from '../auth/auth-cookies';
import { MINUTE_MS } from '../auth/auth-tokens';
import { UserLoader } from '../auth/user-loader';

type ServerEvents = { changed: (kinds: string[]) => void };
type SocketData = { sessionId: string };
/** Browsers send nothing. */
type NoEvents = Record<string, never>;
type RealtimeServer = Server<NoEvents, ServerEvents, NoEvents, SocketData>;
type RealtimeSocket = Socket<NoEvents, ServerEvents, NoEvents, SocketData>;

/**
 * Tells signed-in browsers what kind of records changed, such as "card". They
 * then load what they show again through the API, which checks permissions as
 * always. No personal data ever travels over this connection.
 *
 * Works for one server process. For several, add a socket.io Redis adapter.
 */
@Injectable()
export class RealtimeService
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  private readonly logger = new Logger(RealtimeService.name);
  private io?: RealtimeServer;
  private sweep?: NodeJS.Timeout;

  constructor(
    private readonly adapterHost: HttpAdapterHost,
    private readonly users: UserLoader,
  ) {}

  onApplicationBootstrap(): void {
    const server = this.adapterHost.httpAdapter.getHttpServer() as HttpServer;
    const io: RealtimeServer = new Server(server, {
      path: `/${API_PREFIX}/socket`,
      serveClient: false,
      // Needs no sticky sessions, and nothing is sent by browsers anyway
      transports: ['websocket'],
      maxHttpBufferSize: 1000,
      // Browsers do not apply CORS to web sockets, so check the origin here
      allowRequest: ({ headers }, done) =>
        done(null, ENV.CORS_ORIGINS.includes(headers.origin ?? '')),
    });
    io.use((socket, next) => {
      this.signIn(socket).then(
        (isSignedIn) =>
          next(isSignedIn ? undefined : new Error('UNAUTHENTICATED')),
        (error: unknown) => {
          this.logger.error({ err: error }, 'Socket sign-in failed');
          next(new Error('UNAVAILABLE'));
        },
      );
    });
    this.io = io;
    // Sessions also expire without anyone changing them
    this.sweep = setInterval(() => void this.dropEndedSessions(), MINUTE_MS);
    this.sweep.unref();
  }

  beforeApplicationShutdown(): void {
    clearInterval(this.sweep);
    // Closes the connections without the "you were signed out" reason, so
    // browsers connect again by themselves after a restart
    this.io?.engine.close();
  }

  /**
   * The browser tab that made the change is left out: it reloads its own data.
   */
  announce(kinds: string[], exceptSocketId?: string): void {
    if (!this.io || kinds.length === 0) return;
    const audience = exceptSocketId ? this.io.except(exceptSocketId) : this.io;
    audience.emit('changed', kinds);
    // Signing out, a new password and disabling a user all end sessions
    if (kinds.includes('session') || kinds.includes('user')) {
      void this.dropEndedSessions();
    }
  }

  private async signIn(socket: RealtimeSocket): Promise<boolean> {
    const { cookie } = socket.handshake.headers;
    const user = await this.users.load(readCookieHeader(cookie, ACCESS_COOKIE));
    if (!user) return false;
    socket.data.sessionId = user.sessionId;
    return true;
  }

  private async dropEndedSessions(): Promise<void> {
    const sockets = [...(this.io?.sockets.sockets.values() ?? [])];
    if (sockets.length === 0) return;
    try {
      const ids = new Set(sockets.map(({ data }) => data.sessionId));
      const open = await this.users.findOpenSessions([...ids]);
      for (const socket of sockets) {
        if (!open.has(socket.data.sessionId)) socket.disconnect(true);
      }
    } catch (error) {
      this.logger.error({ err: error }, 'Checking socket sessions failed');
    }
  }
}
