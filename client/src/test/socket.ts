type Listener = (...args: unknown[]) => void;

let listeners: [string, Listener][] = [];

/** Stands in for socket.io-client, see setup.ts. It never connects by itself. */
const socket = {
  id: 'socket-1',
  active: true,
  on(event: string, listener: Listener) {
    listeners.push([event, listener]);
    return socket;
  },
  connect: () => socket,
  disconnect() {
    listeners = [];
    return socket;
  },
};

export const io = () => socket;

/** Acts as the server: calls what the app registered for this event. */
export function receive(event: string, ...args: unknown[]): void {
  for (const [name, listener] of listeners) if (name === event) listener(...args);
}
