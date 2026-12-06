import { Resend } from 'resend';
import { dev } from '$app/environment';
import { env } from '$env/dynamic/private';

/**
 * Product name used in outgoing email. The product is moving from Salto to
 * Chalkboard (pending trademark clearance); change it here only.
 */
export const EMAIL_BRAND = 'Chalkboard';

const DEFAULT_FROM = `${EMAIL_BRAND} <noreply@chalkboardgym.com>`;
const DEFAULT_REPLY_TO = 'support@chalkboardgym.com';

export type Email = {
	to: string;
	subject: string;
	html: string;
	text: string;
};

let client: Resend | undefined;

/**
 * Send one transactional email through Resend. Throws if Resend rejects it.
 * Without RESEND_API_KEY (local dev) the email is printed to the console instead;
 * in production it is dropped with an error log that never includes the body,
 * since bodies can carry sign-in links.
 */
export async function sendEmail(email: Email): Promise<void> {
	const apiKey = env.RESEND_API_KEY;
	if (!apiKey) {
		if (dev) {
			console.info(
				`\n[email] not sent (no RESEND_API_KEY)\nTo: ${email.to}\nSubject: ${email.subject}\n\n${email.text}\n`
			);
		} else {
			console.error(`[email] RESEND_API_KEY is not set; dropped email "${email.subject}"`);
		}
		return;
	}

	client ??= new Resend(apiKey);
	const { error } = await client.emails.send({
		from: env.EMAIL_FROM || DEFAULT_FROM,
		replyTo: env.EMAIL_REPLY_TO || DEFAULT_REPLY_TO,
		to: email.to,
		subject: email.subject,
		html: email.html,
		text: email.text
	});
	if (error) throw new Error(`Resend rejected "${email.subject}": ${error.name}: ${error.message}`);
}

export function escapeHtml(s: string) {
	return s
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;');
}

/** Password reset email: short, plain, no images or tracking. */
export function resetPasswordEmail(user: { name: string; email: string }, url: string): Email {
	const greeting = user.name ? `Hi ${user.name},` : 'Hi,';
	const subject = `Reset your ${EMAIL_BRAND} password`;
	const text = [
		greeting,
		'',
		`Someone asked to reset the password for the ${EMAIL_BRAND} account ${user.email}.`,
		'',
		'To choose a new password, open this link:',
		url,
		'',
		'The link expires in 1 hour and works once.',
		'',
		"If you didn't ask for this, ignore this email. Your password won't change."
	].join('\n');

	const p = 'margin:0 0 16px';
	const html = `<!doctype html>
<html>
<body style="margin:0;padding:24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#0f172a">
<div style="max-width:480px">
<p style="${p}">${escapeHtml(greeting)}</p>
<p style="${p}">Someone asked to reset the password for the ${EMAIL_BRAND} account <strong>${escapeHtml(user.email)}</strong>.</p>
<p style="${p}"><a href="${escapeHtml(url)}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:600">Reset password</a></p>
<p style="${p}">Or paste this link into your browser:<br><a href="${escapeHtml(url)}" style="color:#4f46e5;word-break:break-all">${escapeHtml(url)}</a></p>
<p style="${p}">The link expires in 1 hour and works once.</p>
<p style="${p};color:#475569">If you didn't ask for this, ignore this email. Your password won't change.</p>
</div>
</body>
</html>`;

	return { to: user.email, subject, html, text };
}
