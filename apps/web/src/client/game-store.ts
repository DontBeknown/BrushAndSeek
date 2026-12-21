import type { ClientState } from './game-client';

export class GameStore {
  private state: ClientState = {
    room: null,
    connection: 'idle',
    error: null,
    session: null,
    confirmationPending: false,
    view: null,
    controlPending: false,
  };
  private readonly listeners = new Set<(state: ClientState) => void>();

  get current(): ClientState {
    return this.state;
  }

  subscribe(listener: (state: ClientState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  update(patch: Partial<ClientState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener(this.state);
  }
}
