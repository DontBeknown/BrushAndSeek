import worker from './index';
export { AdmissionCoordinator, RoomObject } from './index';

export default {
  async fetch(request, env, ctx) {
    // Only the platform supplies this after Access authenticates the request.
    if (!ctx.access?.aud || new URL(request.url).origin !== env.ALLOWED_ORIGIN)
      return new Response('Staging access required.', {
        status: 403,
        headers: { 'Cache-Control': 'no-store' },
      });
    return worker.fetch(request, env);
  },
} satisfies ExportedHandler<Env>;
