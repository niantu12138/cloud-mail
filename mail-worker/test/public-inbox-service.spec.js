import { describe, expect, it } from 'vitest';
import publicInboxService from '../src/service/public-inbox-service';

describe('public inbox message rendering', () => {
	it('keeps safe invitation links from long HTML emails', () => {
		const content = `<!doctype html><html><head><style>/* ${'x'.repeat(56000)} */</style></head><body><table><tbody><tr><td><a href="https://example.test/invitations/accept?token=abc">Join workspace</a></td></tr></tbody></table></body></html>`;

		const page = publicInboxService.page({
			alias: 'recipient@example.test',
			messages: [{
				send_email: 'sender@example.test',
				subject: 'Invitation',
				content,
				create_time: '2026-10-18 10:00:00'
			}]
		});

		expect(page).toContain('href="https://example.test/invitations/accept?token=abc"');
		expect(page).toContain('target="_blank"');
		expect(page).toContain('Join workspace');
	});

	it('removes unsafe link targets while retaining safe links', () => {
		const page = publicInboxService.page({
			alias: 'recipient@example.test',
			messages: [{
				send_email: 'sender@example.test',
				subject: 'Links',
				content: '<a href="javascript:alert(1)" onclick="alert(1)">Unsafe</a><a href="https://example.test/continue">Continue</a>',
				create_time: '2026-10-18 10:00:00'
			}]
		});

		expect(page).not.toContain('javascript:');
		expect(page).not.toContain('onclick=');
		expect(page).toContain('href="https://example.test/continue"');
	});
});

describe('public inbox indexing', () => {
	it('writes indexes only for recipients with active public links', async () => {
		const batches = [];
		const activeAliases = new Set(['public@example.test']);
		const env = {
			db: {
				prepare(query) {
					return {
						bind(...values) {
							if (query.startsWith('SELECT')) {
								return { first: async () => activeAliases.has(values[0]) ? { token_hash: 'hash' } : null };
							}
							return { query, values };
						}
					};
				},
				async batch(statements) {
					batches.push(statements);
				}
			}
		};

		await publicInboxService.indexPublicRecipients({ env }, 42, [
			'public@example.test',
			'private@example.test',
			'PUBLIC@example.test'
		]);

		expect(batches).toHaveLength(1);
		expect(batches[0]).toEqual([
			{
				query: 'INSERT OR IGNORE INTO email_recipient_index (recipient, email_id) VALUES (?, ?)',
				values: ['public@example.test', 42]
			},
			{
				query: 'INSERT OR IGNORE INTO public_inbox_message (alias, email_id) VALUES (?, ?)',
				values: ['public@example.test', 42]
			}
		]);
	});
});
