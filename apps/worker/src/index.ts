import { HttpError, errorResponse, requireOrigin, json } from './room/http';
export { RoomObject } from './room/room-object';
export { AdmissionCoordinator } from './admission/admission-coordinator';

export default {
  async fetch(request, env): Promise<Response> {
    try {
      const url = new URL(request.url);
      if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
      if (request.method === 'GET' && url.pathname === '/api/v1/config')
        return json({ uploadsEnabled: ['true'].includes(env.UPLOADS_ENABLED) });
      if (
        request.method !== 'GET' ||
        request.headers.get('Upgrade')?.toLowerCase() === 'websocket'
      )
        requireOrigin(request, env.ALLOWED_ORIGIN);
      if (request.method === 'POST' && url.pathname === '/api/v1/rooms') {
        const decision = await env.ADMISSION.getByName('global').allowSource({
          source: request.headers.get('CF-Connecting-IP') ?? 'local',
          kind: 'create',
        });
        if (!decision.ok)
          throw new HttpError(
            429,
            decision.code,
            decision.message,
            decision.retryAfterMs,
          );
        for (let attempt = 0; attempt < 3; attempt++) {
          const roomId = crypto
            .randomUUID()
            .replaceAll('-', '')
            .slice(0, 8)
            .toUpperCase();
          const internal = new URL(request.url);
          internal.pathname = `/api/v1/rooms/${roomId}/create`;
          const response = await env.ROOMS.getByName(roomId).fetch(
            new Request(internal, request.clone()),
          );
          if (response.status !== 409) return response;
        }
        throw new HttpError(
          503,
          'UNAVAILABLE',
          'Could not create a room. Try again.',
        );
      }
      const route =
        /^\/api\/v1\/rooms\/([A-Z0-9]{4,32})(?:\/(join|socket|leave))?$/.exec(
          url.pathname,
        );
      if (request.method === 'PUT' || request.method === 'GET') {
        const picture =
          /^\/api\/v1\/rooms\/([A-Z0-9]{4,32})\/matches\/[^/]{1,128}\/pictures\/[1-4]$/.exec(
            url.pathname,
          );
        if (picture?.[1]) return env.ROOMS.getByName(picture[1]).fetch(request);
      }
      if (
        route?.[1] &&
        ((request.method === 'GET' && (!route[2] || route[2] === 'socket')) ||
          (request.method === 'POST' &&
            (route[2] === 'join' || route[2] === 'leave')))
      ) {
        if (route[2] === 'join' || route[2] === 'socket') {
          const decision = await env.ADMISSION.getByName('global').allowSource({
            source: request.headers.get('CF-Connecting-IP') ?? 'local',
            kind: 'attempt',
          });
          if (!decision.ok)
            throw new HttpError(
              429,
              decision.code,
              decision.message,
              decision.retryAfterMs,
            );
        }
        return env.ROOMS.getByName(route[1]).fetch(request);
      }
      throw new HttpError(404, 'INVALID_INPUT', 'Unknown API route.');
    } catch (error: unknown) {
      if (error instanceof HttpError && [429, 503].includes(error.status))
        console.info(
          JSON.stringify({
            at: Date.now(),
            operation: 'admission',
            code: error.code,
            sizeBucket: 'not-recorded',
            correlationId: crypto.randomUUID().slice(0, 8),
          }),
        );
      return errorResponse(error);
    }
  },
} satisfies ExportedHandler<Env>;
