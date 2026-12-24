// src/components/pickup/pickupDataService.ts
// PickUp「登录态与数据落点」预留数据入口（规范 §12）。
//
// 第一段只提供接口形状与本机存储读写，不改动任何取流链路、不新增后端路由、不发跨源请求。
// 第二段接入真实平台能力时的对接点：
//  - getCatalogSection()：按内容归属规则返回各栏数据（未登录走网易云公共曲库；登录后走原生平台；
//    平台不支持某栏时整张歌单/榜单为单位回退，不混 id）。
//  - searchAggregate()：并发查已登录平台 + 网易云公共 + 其他可用源，按「歌名+歌手+时长±2s」去重。
//  - resolvePlayback()：四段取流链路 ①原生已登录账号 ②其他已登录平台映射 ③免费通道/公共聚合 ④明确提示权益受限。
//  - 凭据存储键名严格遵循 §12.2（见 CREDENTIAL_KEYS），只写浏览器 localStorage。

import type { PlatformId } from './pickupTypes';
import { PLATFORMS } from './pickupMockData';

/** §12.2 平台凭据 localStorage 键名登记表（令牌只存本浏览器，服务端仅在转发时内存过手）。 */
export const CREDENTIAL_KEYS: Record<PlatformId, readonly string[]> = {
    netease: ['online_provider:netease:cookie'],
    qq: ['online_provider:qq:cookie'],
    kugou: ['online_provider:kugou:cookie', 'online_provider:kugou:token', 'online_provider:kugou:userid', 'online_provider:kugou:dfid'],
    bodian: ['online_provider:bodian:token', 'online_provider:bodian:uid', 'bodian:client_id'],
};

export interface LocalAccountSnapshot {
    providerId: PlatformId;
    hasLocalCredential: boolean;
    activeProvider: boolean;
}

const hasCredentialInBrowser = (providerId: PlatformId): boolean => {
    try {
        return CREDENTIAL_KEYS[providerId].some(k => Boolean(localStorage.getItem(k)));
    } catch {
        return false;
    }
};

export const pickupDataService = {
    /** 读取本浏览器内各平台的登录凭据存在性（不读取值、不上传、不打日志）。 */
    listLocalAccounts(activeProvider: PlatformId | ''): LocalAccountSnapshot[] {
        return (Object.keys(PLATFORMS) as PlatformId[]).map(id => ({
            providerId: id,
            hasLocalCredential: hasCredentialInBrowser(id),
            activeProvider: activeProvider === id,
        }));
    },

    /** 请求在转发时携带给同源 sidecar 的凭据请求头（仅第二段调用；本段不发起请求）。 */
    buildForwardHeaders(providerId: PlatformId): Record<string, string> {
        const headers: Record<string, string> = {};
        try {
            if (providerId === 'qq') {
                const token = localStorage.getItem('online_provider:qq:cookie');
                if (token) headers['X-QQ-Session'] = token;
            } else if (providerId === 'bodian') {
                const token = localStorage.getItem('online_provider:bodian:token');
                const clientId = localStorage.getItem('bodian:client_id');
                if (token) headers['X-Bodian-Session'] = token;
                if (clientId) headers['X-Bodian-Client-Id'] = clientId;
            }
        } catch { /* ignore */ }
        return headers;
    },
};
