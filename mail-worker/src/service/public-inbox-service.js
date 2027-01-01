import BizError from '../error/biz-error';
import { parseHTML } from 'linkedom';

const MAX_MESSAGES = 15;
const MAX_SOURCE_EMAIL_HTML_CHARS = 200000;
const MAX_PUBLIC_TEXT_CHARS = 4000;
const DROP_EMAIL_TAGS = new Set([
	'base', 'button', 'embed', 'form', 'iframe', 'input', 'link', 'meta', 'object',
	'script', 'select', 'style', 'textarea', 'video', 'audio', 'source', 'svg', 'math'
]);
const ALLOWED_EMAIL_TAGS = new Set([
	'a', 'abbr', 'b', 'blockquote', 'br', 'caption', 'center', 'cite', 'code', 'col', 'colgroup',
	'dd', 'del', 'div', 'dl', 'dt', 'em', 'font', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr',
	'i', 'ins', 'li', 'ol', 'p', 'pre', 's', 'small', 'span', 'strong', 'sub', 'sup', 'table',
	'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'u', 'ul', 'wbr'
]);
const ALLOWED_EMAIL_STYLE_PROPERTIES = new Set([
	'background-color', 'border', 'border-bottom', 'border-collapse', 'border-color', 'border-radius',
	'border-spacing', 'border-style', 'border-top', 'border-width', 'color', 'display', 'font-family',
	'font-size', 'font-style', 'font-weight', 'height', 'letter-spacing', 'line-height', 'list-style',
	'margin', 'margin-bottom', 'margin-left', 'margin-right', 'margin-top', 'max-height', 'max-width',
	'min-width', 'padding', 'padding-bottom', 'padding-left', 'padding-right', 'padding-top', 'table-layout',
	'text-align', 'text-decoration', 'text-indent', 'vertical-align', 'white-space', 'width', 'word-break',
	'overflow-wrap'
]);
// 单次请求的保护窗口；前端会自动拆分，用户提交的总数量不受此值限制。
const MAX_ALIASES_PER_REQUEST = 100;
const D1_BATCH_SIZE = 50;
const ICLOUD_STYLE_WORDS = [
	'adder', 'ancient', 'apple', 'astern', 'autumn', 'badge', 'beaver', 'bell', 'birch',
	'bright', 'carbon', 'cedar', 'cinder', 'coast', 'crystal', 'curious', 'daring', 'delta',
	'drift', 'ember', 'fable', 'fiber', 'flicker', 'forest', 'gentle', 'glow', 'golden',
	'harbor', 'hazel', 'hidden', 'jolly', 'juniper', 'kind', 'lagoon', 'lantern', 'lilac',
	'lunar', 'maple', 'meadow', 'mellow', 'mint', 'modern', 'moss', 'noble', 'ocean',
	'olive', 'opal', 'orbit', 'pebble', 'pepper', 'piccolo', 'pine', 'plum', 'polaris',
	'quiet', 'raven', 'river', 'robin', 'rocket', 'sable', 'sage', 'silver', 'simple',
	'smooth', 'solar', 'spark', 'spruce', 'stable', 'stone', 'sunny', 'swift', 'thistle',
	'tiger', 'velvet', 'violet', 'willow', 'winter', 'wise', 'woven', 'zephyr'
];

function configuredDomains(env) {
	let domains = env.domain;
	if (typeof domains === 'string') {
		try {
			domains = JSON.parse(domains);
		} catch {
			domains = [domains];
		}
	}
	if (!Array.isArray(domains)) domains = [domains];
	return domains
		.map(value => String(value || '').trim().replace(/^@/, '').toLowerCase())
		.filter(Boolean);
}

function normalizeAlias(value) {
	const alias = String(value || '').trim().toLowerCase();
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(alias)) {
		throw new BizError('邮箱格式不正确', 400);
	}
	return alias;
}

function tokenFromBytes(bytes) {
	let value = '';
	for (const byte of bytes) value += String.fromCharCode(byte);
	return btoa(value).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function randomIndex(length) {
	return crypto.getRandomValues(new Uint32Array(1))[0] % length;
}

function generatedLocalPart() {
	const first = ICLOUD_STYLE_WORDS[randomIndex(ICLOUD_STYLE_WORDS.length)];
	const second = ICLOUD_STYLE_WORDS[randomIndex(ICLOUD_STYLE_WORDS.length)];
	const separator = ['.', '-', '_'][randomIndex(3)];
	const suffixSeparator = ['.', '-', '_'][randomIndex(3)];
	const suffix = tokenFromBytes(crypto.getRandomValues(new Uint8Array(3)))
		.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 2);
	return `${first}${separator}${second}${suffixSeparator}${suffix}`;
}

async function hashToken(token) {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
	return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function escapeHtml(value) {
	return String(value || '').replace(/[&<>'"]/g, char => ({
		'&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
	}[char]));
}

function decodeHtmlEntities(value) {
	return String(value || '')
		.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
		.replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
		.replace(/&nbsp;/gi, ' ')
		.replace(/&amp;/gi, '&')
		.replace(/&lt;/gi, '<')
		.replace(/&gt;/gi, '>')
		.replace(/&quot;/gi, '"')
		.replace(/&#39;/gi, "'");
}

function htmlToText(html) {
	return decodeHtmlEntities(String(html || '')
		.replace(/<head[\s\S]*?<\/head>/gi, ' ')
		.replace(/<style[\s\S]*?<\/style>/gi, ' ')
		.replace(/<script[\s\S]*?<\/script>/gi, ' ')
		.replace(/<!--[\s\S]*?-->/g, ' ')
		.replace(/<\/?(p|div|br|tr|table|li|h[1-6])\b[^>]*>/gi, '\n')
		.replace(/<[^>]*>/g, ' '));
}

function cleanPlainText(text) {
	return decodeHtmlEntities(String(text || '')
		.replace(/\/\*[\s\S]*?\*\//g, ' ')
		.replace(/@font-face\s*\{[\s\S]*?\}/gi, ' ')
		.replace(/@media[^{]*\{[\s\S]*?\}\s*\}/gi, ' ')
		.replace(/(^|\s)[.#]?[a-z0-9_-]+(?:\[[^\]]+\])?\s*\{[^{}]*\}/gi, ' '));
}

function safeEmailStyle(style) {
	return String(style || '').split(';').map(declaration => {
		const colon = declaration.indexOf(':');
		if (colon < 1) return '';
		const property = declaration.slice(0, colon).trim().toLowerCase();
		const value = declaration.slice(colon + 1).trim();
		if (!ALLOWED_EMAIL_STYLE_PROPERTIES.has(property) || !value || value.length > 200) return '';
		if (/(?:url\s*\(|expression\s*\(|javascript:|@import|behavior\s*:|-moz-binding|[<>\\])/i.test(value)) return '';
		return `${property}: ${value}`;
	}).filter(Boolean).join('; ');
}

function safeEmailLink(value) {
	const href = String(value || '').trim();
	return /^(?:https?:|mailto:|tel:)/i.test(href) && !/[\u0000-\u0020<>"`]/.test(href) ? href : '';
}

function sanitizeEmailHtml(content) {
	const source = String(content || '');
	if (!source || source.length > MAX_SOURCE_EMAIL_HTML_CHARS) return '';

	try {
		const wrapped = /<html[\s>]/i.test(source)
			? source
			: `<!doctype html><html><body>${source}</body></html>`;
		const { document } = parseHTML(wrapped);
		const body = document.body;
		if (!body) return '';

		for (const element of Array.from(body.querySelectorAll('*'))) {
			const tag = String(element.localName || element.tagName || '').toLowerCase();
			if (DROP_EMAIL_TAGS.has(tag)) {
				element.remove();
				continue;
			}

			if (tag === 'img') {
				const alt = element.getAttribute('alt') || '';
				if (alt) element.replaceWith(document.createTextNode(alt));
				else element.remove();
				continue;
			}

			if (!ALLOWED_EMAIL_TAGS.has(tag)) {
				const parent = element.parentNode;
				if (parent) {
					while (element.firstChild) parent.insertBefore(element.firstChild, element);
					parent.removeChild(element);
				}
				continue;
			}

			for (const attribute of Array.from(element.attributes || [])) {
				const name = attribute.name.toLowerCase();
				if (name === 'style') {
					const style = safeEmailStyle(attribute.value);
					if (style) element.setAttribute('style', style);
					else element.removeAttribute(attribute.name);
					continue;
				}

				const allowed = ['title', 'colspan', 'rowspan', 'width', 'height', 'align', 'valign', 'dir', 'lang'];
				if (tag === 'a' && ['href', 'title'].includes(name)) {
					if (name === 'href') {
						const href = safeEmailLink(attribute.value);
						if (href) element.setAttribute('href', href);
						else element.removeAttribute('href');
					}
					continue;
				}
				if (allowed.includes(name)) continue;
				element.removeAttribute(attribute.name);
			}

			if (tag === 'a' && element.hasAttribute('href')) {
				element.setAttribute('target', '_blank');
				element.setAttribute('rel', 'noopener noreferrer nofollow');
			}
		}

		return body.innerHTML;
	} catch (error) {
		console.warn('公开邮件 HTML 清理失败，回退为纯文本:', error);
		return '';
	}
}

function renderPlainText(text) {
	const safeText = cleanPlainText(text).slice(0, MAX_PUBLIC_TEXT_CHARS);
	const urlPattern = /https?:\/\/[^\s<>"']+/gi;
	let html = '';
	let lastIndex = 0;
	for (const match of safeText.matchAll(urlPattern)) {
		const index = match.index ?? 0;
		const rawUrl = match[0];
		let url = rawUrl;
		let trailing = '';
		while (/[.,!?;:)]$/.test(url)) {
			trailing = url.slice(-1) + trailing;
			url = url.slice(0, -1);
		}
		const href = safeEmailLink(url);
		html += escapeHtml(safeText.slice(lastIndex, index));
		html += href
			? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer nofollow">${escapeHtml(url)}</a>${escapeHtml(trailing)}`
			: escapeHtml(rawUrl);
		lastIndex = index + rawUrl.length;
	}
	return `<pre>${html}${escapeHtml(safeText.slice(lastIndex))}</pre>`;
}

function renderMessageBody(row) {
	const safeHtml = sanitizeEmailHtml(row.content);
	if (safeHtml) return `<div class="message-body">${safeHtml}</div>`;
	return `<div class="message-body">${renderPlainText(row.text || htmlToText(row.content))}</div>`;
}

function pendingPage(alias = '') {
	return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="60"><title>收件箱准备中</title><style>body{margin:0;background:#f5f6f8;color:#1f2328;font:15px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}main{max-width:620px;margin:90px auto;padding:28px;background:#fff;border:1px solid #e5e7eb;border-radius:12px}h1{font-size:22px;margin:0 0 10px}p{color:#68707b;line-height:1.6}</style></head><body><main><h1>收件箱正在准备</h1>${alias ? `<p>${escapeHtml(alias)}</p>` : ''}<p>公开收件索引正在同步，请稍后自动刷新。</p></main></body></html>`;
}

const publicInboxService = {
	async createLinks(c, aliases) {
		if (!Array.isArray(aliases) || !aliases.length) throw new BizError('请至少填写一个隐藏邮箱', 400);
		// 处理请求中的全部唯一邮箱；分批写入，避免人为截断到固定数量。
		const unique = [...new Set(aliases.map(normalizeAlias))];
		if (unique.length > MAX_ALIASES_PER_REQUEST) {
			throw new BizError(`单次请求最多处理 ${MAX_ALIASES_PER_REQUEST} 个邮箱，请由客户端自动分批提交`, 413);
		}
		const origin = new URL(c.req.url).origin;
		const now = new Date().toISOString();

		const links = await Promise.all(unique.map(async alias => {
			const token = tokenFromBytes(crypto.getRandomValues(new Uint8Array(32)));
			const tokenHash = await hashToken(token);
			return { alias, token, tokenHash };
		}));

		for (let offset = 0; offset < links.length; offset += D1_BATCH_SIZE) {
			const part = links.slice(offset, offset + D1_BATCH_SIZE);
			await c.env.db.batch(part.map(({ alias, token, tokenHash }) => c.env.db.prepare(
				`INSERT INTO public_inbox_link (alias, token, token_hash, created_at, last_access_at, indexed_at)
				 VALUES (?, ?, ?, ?, NULL, ?)
				 ON CONFLICT(alias) DO UPDATE SET token = excluded.token, token_hash = excluded.token_hash,
				 created_at = excluded.created_at, last_access_at = NULL, indexed_at = excluded.indexed_at`
			).bind(alias, token, tokenHash, now, now)));
		}

		return { links: links.map(({ alias, token }) => ({ alias, url: `${origin}/mail/${token}` })) };
	},

	/** Create project-domain public receive links without creating mailbox accounts. */
	async generateMailboxLinks(c, params, userId) {
		const count = Number(params?.count);
		if (!Number.isSafeInteger(count) || count < 1) {
			throw new BizError('生成数量必须是大于 0 的整数', 400);
		}
		if (count > MAX_ALIASES_PER_REQUEST) {
			throw new BizError(`单次请求最多处理 ${MAX_ALIASES_PER_REQUEST} 个邮箱，请由客户端自动分批提交`, 413);
		}
		const domains = configuredDomains(c.env);
		if (!domains.length) throw new BizError('项目未配置可用域名', 400);
		const domain = String(params?.domain || '').trim().replace(/^@/, '').toLowerCase();
		if (!domains.includes(domain)) throw new BizError('域名不在系统配置中', 400);

		const origin = new URL(c.req.url).origin;
		const now = new Date().toISOString();
		const links = await Promise.all(Array.from({ length: count }, async () => {
			const alias = `${generatedLocalPart()}@${domain}`;
			const token = tokenFromBytes(crypto.getRandomValues(new Uint8Array(32)));
			const tokenHash = await hashToken(token);
			return { alias, token, tokenHash };
		}));

		for (let offset = 0; offset < links.length; offset += D1_BATCH_SIZE) {
			const part = links.slice(offset, offset + D1_BATCH_SIZE);
			await c.env.db.batch(part.map(({ alias, token, tokenHash }) =>
				c.env.db.prepare(`INSERT INTO public_inbox_link (alias, token, token_hash, created_at, last_access_at, indexed_at)
					VALUES (?, ?, ?, ?, NULL, ?)
					ON CONFLICT(alias) DO UPDATE SET token = excluded.token, token_hash = excluded.token_hash,
					created_at = excluded.created_at, last_access_at = NULL, indexed_at = excluded.indexed_at`)
					.bind(alias, token, tokenHash, now, now)
			));
		}

		return {
			domains: [domain],
			links: links.map(({ alias, token }) => ({ alias, url: `${origin}/mail/${token}` }))
		};
	},

	/** List public links for the administrator management page. */
	async listManagedLinks(c, params = {}) {
		const search = String(params.search || '').trim().toLowerCase();
		const size = Math.min(Math.max(Number(params.size) || 30, 1), 100);
		const page = Math.max(Number(params.page) || 1, 1);
		const offset = (page - 1) * size;
		const pattern = search ? `%${search}%` : '%';
		const [countRow, rows] = await Promise.all([
			c.env.db.prepare('SELECT COUNT(*) AS total FROM public_inbox_link WHERE alias LIKE ? COLLATE NOCASE').bind(pattern).first(),
			c.env.db.prepare(`SELECT alias, token, created_at, last_access_at
				FROM public_inbox_link
				WHERE alias LIKE ? COLLATE NOCASE
				ORDER BY created_at DESC, alias ASC LIMIT ? OFFSET ?`).bind(pattern, size, offset).all()
		]);
		const origin = new URL(c.req.url).origin;
		return {
			page,
			size,
			total: Number(countRow?.total || 0),
			links: (rows.results || []).map(row => ({
				alias: row.alias,
				createdAt: row.created_at,
				lastAccessAt: row.last_access_at,
				url: row.token ? `${origin}/mail/${row.token}` : null
			}))
		};
	},

	/** Rotate a token while preserving the mailbox and indexed messages. */
	async rotateLink(c, alias) {
		const normalizedAlias = normalizeAlias(alias);
		const token = tokenFromBytes(crypto.getRandomValues(new Uint8Array(32)));
		const tokenHash = await hashToken(token);
		const now = new Date().toISOString();
		const result = await c.env.db.prepare(`UPDATE public_inbox_link
			SET token = ?, token_hash = ?, created_at = ?, last_access_at = NULL
			WHERE alias = ? COLLATE NOCASE`).bind(token, tokenHash, now, normalizedAlias).run();
		if (!result.meta?.changes) throw new BizError('公开收件链接不存在', 404);
		return { alias: normalizedAlias, url: `${new URL(c.req.url).origin}/mail/${token}` };
	},

	/** Revoke public access without deleting the actual mailbox account. */
	async revokeLink(c, alias) {
		const normalizedAlias = normalizeAlias(alias);
		const result = await c.env.db.prepare('DELETE FROM public_inbox_link WHERE alias = ? COLLATE NOCASE').bind(normalizedAlias).run();
		const changes = Number(result?.meta?.changes || 0);
		if (!changes) throw new BizError('公开收件链接不存在', 404);
		return { alias: normalizedAlias };
	},

	/** Check whether an unregistered address has a public receive link. */
	async hasLink({ env }, alias) {
		const normalizedAlias = normalizeAlias(alias);
		const row = await env.db.prepare('SELECT 1 AS found FROM public_inbox_link WHERE alias = ? COLLATE NOCASE LIMIT 1').bind(normalizedAlias).first();
		return Boolean(row?.found);
	},

	/** Query received history for one privacy mailbox. */
	async queryMessages(c, alias, limit = 50) {
		const normalizedAlias = normalizeAlias(alias);
		const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
		const link = await c.env.db.prepare('SELECT 1 FROM public_inbox_link WHERE alias = ?').bind(normalizedAlias).first();
		const rows = link
			? await c.env.db.prepare(`SELECT e.email_id, e.send_email, e.name, e.subject, e.code, e.text, e.create_time
				FROM email_recipient_index r
				CROSS JOIN email e ON e.email_id = r.email_id
				WHERE r.recipient = ? COLLATE NOCASE AND e.type = 0 AND e.is_del = 0
				ORDER BY e.email_id DESC LIMIT ?`).bind(normalizedAlias, safeLimit).all()
			: await c.env.db.prepare(`SELECT e.email_id, e.send_email, e.name, e.subject, e.code, e.text, e.create_time
				FROM email e
				WHERE e.type = 0 AND e.is_del = 0 AND (
					e.to_email = ? COLLATE NOCASE OR EXISTS (
						SELECT 1 FROM json_each(CASE WHEN json_valid(e.recipient) THEN e.recipient ELSE '[]' END) AS recipient_value
						WHERE json_extract(recipient_value.value, '$.address') = ? COLLATE NOCASE
					)
				)
				ORDER BY e.email_id DESC LIMIT ?`).bind(normalizedAlias, normalizedAlias, safeLimit).all();
		return { alias: normalizedAlias, messages: rows.results || [] };
	},

	async renderPage(c, token) {
		if (!/^[A-Za-z0-9_-]{32,64}$/.test(String(token || ''))) return null;
		const tokenHash = await hashToken(token);

		try {
			// 公开链接以 D1 为准：token_hash 是唯一索引，避免依赖 KV put 上限或旧 KV 脏缓存。
			const link = await c.env.db.prepare('SELECT alias FROM public_inbox_link WHERE token_hash = ?').bind(tokenHash).first();
			if (!link) return null;
			const rows = await c.env.db.prepare(`SELECT e.send_email, e.name, e.subject, e.code, e.text, e.content, e.create_time
				FROM public_inbox_message m
				CROSS JOIN email e ON e.email_id = m.email_id
				WHERE m.alias = ? AND e.type = 0 AND e.is_del = 0
				ORDER BY e.email_id DESC LIMIT ?`).bind(link.alias, MAX_MESSAGES).all();
			return this.page({ alias: link.alias, messages: rows.results || [] });
		} catch (error) {
			if (String(error?.message || error).includes('daily row read limit')) {
				return pendingPage();
			}
			throw error;
		}
	},

	/** Index a new received mail only when its recipient has an active public link. */
	async indexPublicRecipients({ env }, emailId, recipients) {
		const aliases = [...new Set((recipients || []).map(value => String(value || '').trim().toLowerCase()).filter(Boolean))];
		if (!aliases.length) return;

		try {
			const publicAliases = [];
			for (const alias of aliases) {
				const link = await env.db.prepare('SELECT token_hash FROM public_inbox_link WHERE alias = ?').bind(alias).first();
				if (link?.token_hash) publicAliases.push(alias);
			}

			for (let offset = 0; offset < publicAliases.length; offset += Math.floor(D1_BATCH_SIZE / 2)) {
				const part = publicAliases.slice(offset, offset + Math.floor(D1_BATCH_SIZE / 2));
				await env.db.batch(part.flatMap(alias => [
					env.db.prepare('INSERT OR IGNORE INTO email_recipient_index (recipient, email_id) VALUES (?, ?)').bind(alias, emailId),
					env.db.prepare('INSERT OR IGNORE INTO public_inbox_message (alias, email_id) VALUES (?, ?)').bind(alias, emailId)
				]));
			}
		} catch (error) {
			console.error('公开收件链接索引失败:', error);
		}
	},

	page({ alias, messages }) {
		const cards = messages.length
			? messages.slice(0, MAX_MESSAGES).map(row => `<article><div class="meta">${escapeHtml(row.name || row.send_email)} · ${escapeHtml(row.create_time)}</div><h2>${escapeHtml(row.subject || '(无主题)')}</h2>${row.code ? `<p class="code">验证码：${escapeHtml(row.code)}</p>` : ''}${renderMessageBody(row)}</article>`).join('')
			: '<p class="empty">暂未收到此隐藏邮箱的邮件。新邮件到达后刷新本页即可查看。</p>';
		return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>收件箱</title><style>body{margin:0;background:#f5f6f8;color:#1f2328;font:15px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}main{max-width:820px;margin:36px auto;padding:0 18px}header{margin-bottom:20px}h1{font-size:22px;margin:0 0 8px}header p,.meta,.empty{color:#68707b}article{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:18px;margin:12px 0;overflow:hidden}h2{font-size:17px;margin:8px 0}.code{display:inline-block;color:#0b6b31;background:#e9f8ed;border-radius:7px;padding:5px 9px;font-weight:700}.message-body{overflow-wrap:anywhere;word-break:break-word;line-height:1.55}.message-body a{color:#1677d2;text-decoration:underline}.message-body table{max-width:100%;border-collapse:collapse}.message-body td,.message-body th{overflow-wrap:anywhere}.message-body pre{white-space:pre-wrap;word-break:break-word}.message-body img{max-width:100%;height:auto}</style></head><body><main><header><h1>收件箱</h1><p>${escapeHtml(alias)}</p></header>${cards}</main></body></html>`;
	}
};

export default publicInboxService;
