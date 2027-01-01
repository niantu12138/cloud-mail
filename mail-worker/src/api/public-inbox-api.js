import app from '../hono/hono';
import result from '../model/result';
import userContext from '../security/user-context';
import BizError from '../error/biz-error';
import publicInboxService from '../service/public-inbox-service';

app.post('/inbox-link/links', async (c) => {
	if (userContext.getUser(c).email !== c.env.admin) throw new BizError('仅管理员可生成公开收件链接', 403);
	const data = await publicInboxService.createLinks(c, (await c.req.json()).aliases);
	return c.json(result.ok(data));
});

app.post('/inbox-link/generate-mailboxes', async (c) => {
	if (userContext.getUser(c).email !== c.env.admin) throw new BizError('仅管理员可生成域名邮箱链接', 403);
	const data = await publicInboxService.generateMailboxLinks(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok(data));
});

app.get('/inbox-link/messages', async (c) => {
	if (userContext.getUser(c).email !== c.env.admin) throw new BizError('仅管理员可查询隐私邮箱邮件', 403);
	const data = await publicInboxService.queryMessages(c, c.req.query('email') || '', c.req.query('limit') || 50);
	return c.json(result.ok(data));
});

app.get('/inbox-link/managed', async (c) => {
	if (userContext.getUser(c).email !== c.env.admin) throw new BizError('仅管理员可管理公开收件链接', 403);
	const data = await publicInboxService.listManagedLinks(c, c.req.query());
	return c.json(result.ok(data));
});

app.post('/inbox-link/rotate', async (c) => {
	if (userContext.getUser(c).email !== c.env.admin) throw new BizError('仅管理员可管理公开收件链接', 403);
	const data = await publicInboxService.rotateLink(c, (await c.req.json()).alias);
	return c.json(result.ok(data));
});

app.delete('/inbox-link/revoke', async (c) => {
	if (userContext.getUser(c).email !== c.env.admin) throw new BizError('仅管理员可管理公开收件链接', 403);
	const data = await publicInboxService.revokeLink(c, c.req.query('alias'));
	return c.json(result.ok(data));
});

export default publicInboxService;
