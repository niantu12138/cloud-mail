import http from '@/axios/index.js';

export function settingSet(setting) {
    return http.put('/setting/set', setting)
}

export function settingQuery() {
    return http.get('/setting/query')
}

export function websiteConfig() {
    return http.get('/setting/websiteConfig')
}

export function setBackground(background) {
    return http.put('/setting/setBackground',{background})
}

export function deleteBackground() {
    return http.delete('/setting/deleteBackground')
}

export function setBlackList(params) {
    return http.put('/setting/setBlacklist', params)
}

/** 批量生成隐藏邮箱的公开收件链接。 */
export function createPublicInboxLinks(aliases) {
    return http.post('/inbox-link/links', { aliases })
}

/** 按项目已配置域名批量创建邮箱和公开收件链接。 */
export function generateMailboxLinks(count, domain) {
    return http.post('/inbox-link/generate-mailboxes', { count, domain }, { timeout: 30000 })
}

/** 查询指定隐私邮箱收到的邮件。 */
export function queryPublicInboxMessages(email, limit = 50) {
    return http.get('/inbox-link/messages', {
        params: { email, limit },
        cancelKey: 'public-inbox-messages'
    })
}

/** 分页列出公开收件链接，供管理员管理页使用。 */
export function listManagedPublicInboxLinks(params = {}) {
    return http.get('/inbox-link/managed', {
        params,
        cancelKey: 'public-inbox-managed-links'
    })
}

/** 为指定邮箱轮换公开收件链接。 */
export function rotatePublicInboxLink(alias) {
    return http.post('/inbox-link/rotate', { alias })
}

/** 撤销指定邮箱的公开收件链接。 */
export function revokePublicInboxLink(alias) {
    return http.delete('/inbox-link/revoke', { params: { alias } })
}
