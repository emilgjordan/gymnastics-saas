import { dev } from '$app/environment';
import { injectAnalytics, type BeforeSendEvent } from '@vercel/analytics/sveltekit';

// Vercel Web Analytics: anonymous page views, no cookies. Runs in the browser only.
// Before a page view leaves the browser, drop the query string and hash and hide invite
// tokens in the path, so password-reset and invite links never reach Vercel.
injectAnalytics({
	mode: dev ? 'development' : 'production',
	beforeSend(event: BeforeSendEvent) {
		const url = new URL(event.url);
		url.search = '';
		url.hash = '';
		url.pathname = url.pathname.replace(/^\/invite\/[^/]+/, '/invite/[token]');
		return { ...event, url: url.toString() };
	}
});
