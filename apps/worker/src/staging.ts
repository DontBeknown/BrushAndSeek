import { createRemoteJWKSet, jwtVerify } from 'jose';
import worker from './index';
export { AdmissionCoordinator, RoomObject } from './index';

// The Static Assets router does not forward ctx.access to this Worker.
const issuer = 'https://lively-dawn-e7c5.cloudflareaccess.com';
const audience =
  'd18c548523701b1283b4029e5eccf4e61616a49aca968a8d01b90fa4a727b0ca';
const keys = createRemoteJWKSet(new URL(issuer + '/cdn-cgi/access/certs'));

export default {
  async fetch(request, env) {
    const token = request.headers.get('Cf-Access-Jwt-Assertion');
    if (token && new URL(request.url).origin === env.ALLOWED_ORIGIN) {
      const verified = await jwtVerify(token, keys, {
        issuer,
        audience,
        algorithms: ['RS256'],
        requiredClaims: ['exp'],
      }).catch(() => null);
      if (verified) return worker.fetch(request, env);
    }
    return new Response('Staging access required.', {
      status: 403,
      headers: { 'Cache-Control': 'no-store' },
    });
  },
} satisfies ExportedHandler<Env>;
