import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import { api, refreshSession, setSocketId, toApiError } from '@/lib/api/client';
import { ME_KEY } from '@/lib/api/query-client';
import { queriesFor } from './changed-queries';

/** Changes that come close together, as at a busy gate, cause one reload. */
const GATHER_MS = 500;
const RETRY_MS = 5000;

/**
 * Keeps a connection on which the API tells what kind of records changed, and
 * loads those again where they are on screen. Everything also works without it.
 */
export function LiveUpdates() {
  const client = useQueryClient();

  useEffect(() => {
    const { origin, pathname } = new URL(api.defaults.baseURL!);
    const socket: Socket<{ changed: (kinds: string[]) => void }> = io(origin, {
      path: `${pathname}/socket`,
      transports: ['websocket'],
    });
    const changed = new Set<string>();
    let gathering: ReturnType<typeof setTimeout> | undefined;
    let retrying: ReturnType<typeof setTimeout> | undefined;
    let wasConnected = false;
    let failures = 0;
    let isOver = false;

    const reload = () => {
      gathering = undefined;
      for (const queryKey of [...changed].flatMap(queriesFor)) void client.invalidateQueries({ queryKey });
      changed.clear();
    };

    /** The connection was refused or ended, most often because the session needs a refresh. */
    const signInAgain = async () => {
      try {
        await refreshSession();
        if (!isOver) socket.connect();
      } catch (cause) {
        if (isOver) return;
        // The session is over: checking who is signed in leads to the sign-in page
        if (toApiError(cause).status === 401) void client.invalidateQueries({ queryKey: ME_KEY });
        else retryLater();
      }
    };
    const retryLater = () => {
      clearTimeout(retrying);
      retrying = setTimeout(() => void signInAgain(), failures++ === 0 ? 0 : RETRY_MS);
    };

    socket.on('connect', () => {
      setSocketId(socket.id);
      failures = 0;
      // Changes may have been missed in between
      if (wasConnected) void client.invalidateQueries();
      wasConnected = true;
    });
    socket.on('changed', (kinds) => {
      for (const kind of kinds) changed.add(kind);
      gathering ??= setTimeout(reload, GATHER_MS);
    });
    // After network trouble the socket tries again by itself and stays active
    socket.on('connect_error', () => {
      if (!socket.active) retryLater();
    });
    socket.on('disconnect', (reason) => {
      setSocketId(undefined);
      if (reason === 'io server disconnect') retryLater();
    });

    return () => {
      isOver = true;
      clearTimeout(gathering);
      clearTimeout(retrying);
      setSocketId(undefined);
      socket.disconnect();
    };
  }, [client]);

  return null;
}
