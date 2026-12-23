import type { ClientState } from '../client/game-client';

export function recoveryContent(state: ClientState, hasRoomCode: boolean) {
  switch (state.connection) {
    case 'replaced':
      return {
        title: 'This game is open in another tab',
        copy: 'Resume here to switch back to this tab.',
        retry: false,
      };
    case 'expired':
      return {
        title: 'Session ended',
        copy: 'Your seat has expired. Join again if a Lobby seat is available.',
        retry: false,
      };
    case 'reconnecting':
      return {
        title: 'Reconnecting…',
        copy: 'The clock is still running. Your last confirmed state will return.',
        retry: true,
      };
    case 'offline':
      return hasRoomCode
        ? {
            title: 'Connection interrupted',
            copy: 'Reconnect to restore your last confirmed state. The clock is still running.',
            retry: true,
          }
        : null;
    case 'connecting':
      return hasRoomCode
        ? {
            title: 'Opening your Lobby…',
            copy: 'Restoring your seat and the latest confirmed state.',
            retry: false,
          }
        : null;
    case 'idle':
      return state.error
        ? {
            title: /full/i.test(state.error)
              ? 'Room full'
              : /recover/i.test(state.error)
                ? 'Lobby recovering'
                : 'Couldn’t open the room',
            copy: state.error,
            retry: false,
          }
        : null;
    case 'connected':
      return null;
  }
}
