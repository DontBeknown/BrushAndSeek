import worker from './index';
export { AdmissionCoordinator, RoomObject } from './index';

export default {
  async fetch(request, env) {
    if (new URL(request.url).origin !== env.ALLOWED_ORIGIN)
      return new Response('Unknown staging host.', { status: 403 });
    return worker.fetch(request, env);
  },
} satisfies ExportedHandler<Env>;
