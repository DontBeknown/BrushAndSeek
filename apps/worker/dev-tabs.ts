import worker, { AdmissionCoordinator, RoomObject } from './src/index';
export { AdmissionCoordinator, RoomObject };

// Each tab has its own host-only cookie. Only the local launcher uses this entry.
export default {
  fetch(request, env) {
    const origin = new URL(request.url).origin;
    if (!/^https:\/\/p[123]\.localhost:8793$/.test(origin))
      return new Response(null, { status: 404 });
    if (request.headers.has('Origin')) {
      if (request.headers.get('Origin') !== origin)
        return new Response(null, { status: 403 });
      request = new Request(request);
      request.headers.set('Origin', env.ALLOWED_ORIGIN);
    }
    return worker.fetch(request, env);
  },
} satisfies ExportedHandler<Env>;
