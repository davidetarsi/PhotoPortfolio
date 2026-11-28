import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export function installOutboundMocks({ expectedHostname, expectedOrigin, notifyUrl }) {
  const siteverifyCalls = [];
  const notificationCalls = [];
  let verificationResponse = null;
  let notificationStatus = 204;
  const network = setupServer();

  network.use(
    http.post(SITEVERIFY_URL, async ({ request }) => {
      const body = await request.json().catch(() => ({}));
      siteverifyCalls.push({
        response: typeof body.response === 'string' ? body.response : null,
        secretIsQa: body.secret === 'qa-not-a-secret',
      });
      return HttpResponse.json({
        success:
          verificationResponse?.success ??
          (body.secret === 'qa-not-a-secret' && body.response === 'qa-token'),
        hostname: verificationResponse?.hostname ?? expectedHostname,
        action: verificationResponse?.action ?? 'contact',
      });
    }),
    http.post(notifyUrl, async ({ request }) => {
      notificationCalls.push({ method: request.method, url: request.url });
      return new HttpResponse(null, { status: notificationStatus });
    }),
  );
  network.listen({
    onUnhandledRequest(request) {
      if (expectedOrigin && new URL(request.url).origin === expectedOrigin) return;
      throw new Error('Blocked unhandled outbound request');
    },
  });

  return {
    network,
    siteverifyCalls,
    notificationCalls,
    setVerificationResponse(value) {
      verificationResponse = value;
    },
    setNotificationStatus(value) {
      notificationStatus = value;
    },
    close: async () => network.close(),
  };
}
