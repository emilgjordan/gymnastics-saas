import { betterAuth } from 'better-auth/minimal';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { env } from '$env/dynamic/private';
import { getRequestEvent } from '$app/server';
import { waitUntil } from '@vercel/functions';
import { db } from '$lib/server/db';
import { resetPasswordEmail, sendEmail } from '$lib/server/email';

export const githubEnabled = Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET);

// On Vercel, fall back to the project's production URL so ORIGIN doesn't have to be set by hand.
const vercelUrl = (host?: string) => (host ? `https://${host}` : undefined);
const baseURL = env.ORIGIN || vercelUrl(env.VERCEL_PROJECT_PRODUCTION_URL);

export const auth = betterAuth({
	baseURL,
	trustedOrigins: [baseURL, vercelUrl(env.VERCEL_URL), vercelUrl(env.VERCEL_BRANCH_URL)].filter(
		(o): o is string => !!o
	),
	secret: env.BETTER_AUTH_SECRET,
	database: drizzleAdapter(db, { provider: 'pg' }),
	emailAndPassword: {
		enabled: true,
		minPasswordLength: 8,
		resetPasswordTokenExpiresIn: 60 * 60, // 1 hour; the email says so
		revokeSessionsOnPasswordReset: true,
		sendResetPassword: async ({ user, url }) => {
			await sendEmail(resetPasswordEmail(user, url));
		}
	},
	advanced: {
		// Send emails after the response so a reset request takes the same time whether
		// or not the account exists. On Vercel, waitUntil keeps the function alive until
		// the send finishes; elsewhere (Node server, dev) it's a no-op and the promise
		// simply runs on. Better Auth catches and logs failures.
		backgroundTasks: { handler: waitUntil }
	},
	rateLimit: {
		// Defaults (on in production, 100 requests / 10s per IP) plus tighter limits for
		// the reset endpoints. Only applies to requests that go through auth.handler.
		customRules: {
			'/request-password-reset': { window: 60, max: 3 },
			'/reset-password': { window: 60, max: 5 }
		}
	},
	// Cache the session in a signed cookie so most requests (including hover
	// preloads) don't need a database round-trip to resolve the user.
	session: { cookieCache: { enabled: true, maxAge: 5 * 60 } },
	socialProviders: githubEnabled
		? {
				github: {
					clientId: env.GITHUB_CLIENT_ID!,
					clientSecret: env.GITHUB_CLIENT_SECRET!
				}
			}
		: {},
	plugins: [
		sveltekitCookies(getRequestEvent) // make sure this is the last plugin in the array
	]
});
