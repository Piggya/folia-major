#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Folia 未登录音源巡检 · 宿主机只读探针（兼容 Python 3.6.8，服务器 cron 直跑）

硬红线与安全边界：
  - 绝不 exec 进入任何生产 sidecar（仅 `docker inspect` 只读读取 RestartCount/StartedAt/OOMKilled/Health 元数据）；
  - 所有 HTTP 检查均从宿主机发往 127.0.0.1:18080（gateway）或公网上游，不携带任何 Cookie / Token / 会话头；
  - 不修改任何配置、不重启容器、不写业务目录；只在 stdout 输出一行 `###JSON###{...}`。

修正 PK-P43 / PK-P44：
  - 5 首固定测试集改用官方核实真 ID 与真实曲长（不再用写错的 185809/27999315/30228080/18420278）；
  - resolve 传真实 durationMs（绝不传 durationMs:0 绕过试听拦截），并保留曲目真实 restricted 属性；
  - 完整曲判定：剔除 preview 后，按 Content-Range 总字节 ÷ 真实曲长折算码率 >= 80 kbps（PK-P44），不再只看 HTTP 200；
  - 额外检查「搜索首行同名行」：模拟真实用户点击第一个歌名完全相等的搜索结果，识别 116s 短版/替身与误报 auth-required。

模式：--light（默认，快速） / --full（额外跑匿名三家上游与洛雪各平台链路抽样）
"""
import json
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
GW = 'http://127.0.0.1:18080'
AGG_BASE = 'https://neteaseapi.gksm.store'
AGG_FALLBACK_BASE = 'https://api.qijieya.cn/meting/'

# 经官方 music.163.com 核实（closeout-report-20261225.md）：真 ID + 真实 durationMs
SONGS = [
    {'mediaId': '186016', 'title': '晴天', 'artist': '周杰伦', 'durationMs': 269000, 'kw': '晴天 周杰伦'},
    {'mediaId': '185709', 'title': '稻香', 'artist': '周杰伦', 'durationMs': 223453, 'kw': '稻香 周杰伦'},
    {'mediaId': '28815250', 'title': '平凡之路', 'artist': '朴树', 'durationMs': 302119, 'kw': '平凡之路 朴树'},
    {'mediaId': '25706282', 'title': '夜空中最亮的星', 'artist': '逃跑计划', 'durationMs': 252235, 'kw': '夜空中最亮的星 逃跑计划'},
    {'mediaId': '418603077', 'title': '告白气球', 'artist': '周杰伦', 'durationMs': 215146, 'kw': '告白气球 周杰伦'},
]

FULL_SET = '--full' in sys.argv
out = {
    'probe': 'host-fixed-v2',
    'mode': 'full' if FULL_SET else 'light',
    'at': time.strftime('%Y-%m-%dT%H:%M:%S%z'),
    'healthz': {},
    'e2eCanonical': [],
    'searchFirstExact': [],
    'qijieyaVsGksm': [],
    'kugouPublicVerify': None,
    'containers': [],
    'lxOrder': {},
    'lxHealth': {},
}


def http_req(url, method='GET', body=None, headers=None, timeout=20, raw=False):
    hdrs = {'User-Agent': UA}
    if headers:
        hdrs.update(headers)
    data = None
    if body is not None:
        data = json.dumps(body, ensure_ascii=False).encode('utf-8') if isinstance(body, (dict, list)) else body
        hdrs['Content-Type'] = 'application/json'
    req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
    t0 = time.time()
    try:
        resp = urllib.request.urlopen(req, timeout=timeout)
        raw_bytes = resp.read() if raw else resp.read(65536)
        ms = int((time.time() - t0) * 1000)
        info = {
            'status': resp.status,
            'ct': (resp.headers.get('Content-Type') or '').split(';')[0],
            'cr': resp.headers.get('Content-Range') or '',
            'cl': resp.headers.get('Content-Length') or '',
            'ms': ms,
            'raw': raw_bytes,
        }
        try:
            return info, json.loads(raw_bytes.decode('utf-8', 'replace')), None
        except Exception:
            return info, None, None
    except urllib.error.HTTPError as e:
        raw_bytes = e.read() if raw else e.read(65536)
        ms = int((time.time() - t0) * 1000)
        info = {
            'status': e.code,
            'ct': (e.headers.get('Content-Type') or '').split(';')[0],
            'cr': e.headers.get('Content-Range') or '',
            'ms': ms,
            'raw': raw_bytes,
        }
        try:
            return info, json.loads(raw_bytes.decode('utf-8', 'replace')), None
        except Exception:
            return info, None, None
    except Exception as e:  # noqa: BLE001
        return {'status': None, 'ms': int((time.time() - t0) * 1000)}, None, str(e)[:160]


def detect_magic(buf):
    if not buf or len(buf) < 4:
        return False
    if buf[0:3] == b'ID3':
        return True
    if buf[0:4] in (b'fLaC', b'OggS'):
        return True
    if buf[0:4] == b'RIFF' and buf[8:12] == b'WAVE':
        return True
    if buf[4:8] == b'ftyp':
        return True
    for i in range(min(len(buf), 4096) - 4):
        if buf[i] == 0xFF and (buf[i + 1] & 0xE0) == 0xE0 and (buf[i + 1] & 0x06) != 0:
            return True
    return False


def probe_stream(url, expected_dur_ms=0, timeout=25):
    info, _, err = http_req(url, headers={'Range': 'bytes=0-65535'}, timeout=timeout, raw=True)
    buf = info.get('raw') or b''
    ct = info.get('ct') or ''
    cr = info.get('cr') or ''
    total = None
    if '/' in cr and cr.rsplit('/', 1)[-1].strip().isdigit():
        total = int(cr.rsplit('/', 1)[-1].strip())
    elif info.get('status') == 200 and str(info.get('cl') or '').isdigit():
        total = int(info['cl'])
    magic = detect_magic(buf[:8192])
    non_audio = any(x in ct.lower() for x in ('text/html', 'application/json', 'text/xml'))
    playable = bool(info.get('status') in (200, 206) and magic and not non_audio and len(buf) >= 1024)
    kbps = None
    if total and expected_dur_ms and expected_dur_ms > 0:
        kbps = round(total * 8.0 / (expected_dur_ms / 1000.0) / 1000.0, 1)
    # PK-P44：完整曲体量 = 可播 + 非试听 + 折算码率 >= 80 kbps（且总字节 >= 500KB，防极小文件）
    full_track = bool(playable and kbps is not None and kbps >= 80 and (total or 0) >= 500000)
    return {
        'http': info.get('status'), 'ct': ct, 'cr': cr, 'totalBytes': total,
        'readBytes': len(buf), 'ms': info.get('ms'), 'kbps': kbps, 'magic': magic,
        'playable': playable, 'fullTrack': full_track, 'error': err,
    }


def do_resolve(song_payload):
    st_info, j, err = http_req(GW + '/api/pickup/playback/resolve', method='POST',
                               body={'song': song_payload, 'quality': 'standard'}, timeout=35)
    rec = {
        'ok': bool(j.get('ok')) if isinstance(j, dict) else False,
        'resolveMs': st_info.get('ms'),
        'branch': j.get('branch') if isinstance(j, dict) else None,
        'via': j.get('via') if isinstance(j, dict) else None,
        'code': j.get('code') if isinstance(j, dict) else None,
        'message': j.get('message') if isinstance(j, dict) else (err or 'non-json'),
        'lyricRef': j.get('lyricRef') if isinstance(j, dict) else None,
    }
    if rec['ok'] and isinstance(j, dict) and j.get('url'):
        u = j['url'] if j['url'].startswith('http') else GW + j['url']
        rec['stream'] = probe_stream(u, song_payload.get('durationMs') or 0)
        rec['fullTrackOk'] = rec['stream']['fullTrack']
    else:
        rec['stream'] = {'playable': False, 'fullTrack': False}
        rec['fullTrackOk'] = False
    rec['authRequiredFalseAlarm'] = (rec['code'] == 'auth-required') or ('需要登录' in str(rec['message'] or ''))
    return rec


def main():
    # 1. 健康端点（宿主机 curl/urllib 打 127.0.0.1:18080）
    for name, path in (('site', '/'), ('pickupHealthz', '/api/pickup/healthz'),
                       ('lxHealthz', '/lx/healthz'), ('anonymousHealthz', '/anonymous/healthz')):
        info, j, err = http_req(GW + path, timeout=10)
        out['healthz'][name] = {'http': info.get('status'), 'ok': (info.get('status') == 200 and (j is None or not j.get('error'))), 'ms': info.get('ms'), 'error': err}
        if name == 'lxHealthz' and isinstance(j, dict):
            out['lxHealth'] = j

    # 2. 固定 5 首官方核实真 ID（真实 durationMs，模拟受限原唱行 → 检验③段免费通道能力）
    for s in SONGS:
        payload = {
            'platform': 'netease', 'originSrc': 'netease', 'mediaId': s['mediaId'],
            'title': s['title'], 'artist': s['artist'], 'durationMs': s['durationMs'],
            'restricted': True, 'tag': 'vip',
        }
        rec = {'title': s['title'], 'mediaId': s['mediaId'], 'durationMs': s['durationMs']}
        rec.update(do_resolve(payload))
        out['e2eCanonical'].append(rec)
        time.sleep(0.4)

    # 3. 搜索首行同名行（真实用户在浏览器点第一个歌名完全相等的行对应的 payload）
    for s in SONGS:
        _, j, err = http_req(GW + '/api/pickup/search', method='POST', body={'keyword': s['kw']}, timeout=25)
        items = (j or {}).get('items') or [] if isinstance(j, dict) else []
        first = items[0] if items else None
        exact = None
        for it in items:
            if str(it.get('title') or '').strip() == s['title']:
                exact = it
                break
        rec = {'title': s['title'], 'expectedDurationMs': s['durationMs'], 'searchCount': len(items), 'error': err}
        for tag, row in (('firstOverall', first), ('firstExactTitle', exact)):
            if not row:
                rec[tag] = None
                continue
            dur = int(row.get('durationMs') or 0)
            rec[tag] = {
                'platform': row.get('platform'), 'originSrc': row.get('originSrc'),
                'mediaId': row.get('mediaId'), 'rowTitle': row.get('title'), 'rowArtist': row.get('artist'),
                'durationMs': dur, 'restricted': row.get('restricted'),
                'shortVersionVsExpected': bool(dur > 0 and s['durationMs'] > 0 and dur < s['durationMs'] * 0.75),
            }
        if exact:
            # 与前端一致：传递该行的真实 restricted（不强制改成 True，也不传 durationMs:0）
            sp = {
                'platform': exact.get('platform'), 'originSrc': exact.get('originSrc') or exact.get('platform'),
                'mediaId': exact.get('mediaId'), 'title': exact.get('title'), 'artist': exact.get('artist'),
                'durationMs': int(exact.get('durationMs') or 0),
                'restricted': bool(exact.get('restricted') or exact.get('tag') == 'vip'),
                'tag': exact.get('tag') or '', 'albumId': exact.get('albumId') or '',
                'albumAudioId': exact.get('albumAudioId') or '', 'sources': exact.get('sources') or [],
            }
            rr = do_resolve(sp)
            rec['resolveOfFirstExact'] = rr
            dur = sp['durationMs']
            rec['matchesOriginalDuration'] = bool(
                rec['resolveOfFirstExact']['ok'] and dur > 0 and
                abs(dur - s['durationMs']) <= max(8000, s['durationMs'] * 0.05)
            )
            rec['originalFullTrackOk'] = bool(
                rec['resolveOfFirstExact']['fullTrackOk'] and rec['matchesOriginalDuration'] and
                not rec['firstExactTitle'].get('shortVersionVsExpected')
            )
        else:
            rec['originalFullTrackOk'] = False
        out['searchFirstExact'].append(rec)
        time.sleep(0.4)

    # 4. qijieya 兜底可用性与「之前被 gksm 试听短路的样本」直接验证（匿名 sidecar /audio aggregate 直取）
    for s in SONGS:
        # 直接经 gateway 反代 anonymous/audio（opaque id 为 aggregate.<base64url>）
        import base64
        payload = {'p': 'aggregate', 'i': s['mediaId'], 'x': {'source': 'netease'}, 't': s['title'], 'a': s['artist'], 'd': s['durationMs'], 'r': 1}
        b64 = base64.urlsafe_b64encode(json.dumps(payload, separators=(',', ':')).encode('utf-8')).decode('ascii').rstrip('=')
        info, j, err = http_req(GW + '/anonymous/audio?id=' + urllib.parse.quote('aggregate.' + b64) + '&quality=standard', timeout=30)
        rec = {'title': s['title'], 'mediaId': s['mediaId'], 'expectedDurationMs': s['durationMs'], 'sidecarHttp': info.get('status')}
        if isinstance(j, dict) and j.get('url'):
            rec['preview'] = bool(j.get('preview'))
            rec['provider'] = j.get('provider')
            rec['attribution'] = j.get('attribution')
            rec['via'] = j.get('via')
            rec['stream'] = probe_stream(j['url'], s['durationMs'])
        else:
            rec['errorCode'] = ((j or {}).get('error') or {}).get('code') if isinstance(j, dict) else None
            rec['stream'] = {'playable': False, 'fullTrack': False}
        out['qijieyaVsGksm'].append(rec)
        time.sleep(0.3)

    # 5. 酷狗公开取流上游状态（宿主机 curl 直连公网酷狗移动端 & kugou-api 经 gateway 反代，绝不 exec）
    try:
        info, j, _ = http_req(GW + '/kugou/search?keywords=' + urllib.parse.quote('晴天 周杰伦') + '&page=1&pagesize=3', timeout=12)
        lists = ((j or {}).get('data') or {}).get('lists') or []
        h = (lists[0].get('FileHash') or lists[0].get('hash')) if lists else ''
        ku = {}
        if h:
            _, sj, _ = http_req(GW + '/kugou/song/url?hash=%s&quality=128' % h, timeout=12)
            ku = {'errcode': (sj or {}).get('errcode'), 'status': (sj or {}).get('status'), 'error': (sj or {}).get('error')}
        out['kugouPublicVerify'] = {'searchHttp': info.get('status'), 'hashFound': bool(h), 'songUrl': ku}
    except Exception as e:  # noqa: BLE001
        out['kugouPublicVerify'] = {'error': str(e)[:120]}

    # 6. 只读 docker inspect 容器元数据（不 exec、不重启、不改任何状态）
    names = [
        'folia-backend-1', 'folia-anonymous-api-1', 'folia-lx-api-1', 'folia-netease-api-1',
        'folia-gateway-1', 'folia-bodian-api-1', 'folia-kugou-api-1', 'folia-qq-api-1',
    ]
    for n in names:
        try:
            p = subprocess.run(
                ['docker', 'inspect', '-f', '{{.RestartCount}}|{{.State.StartedAt}}|{{.State.OOMKilled}}|{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}', n],
                stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=8,
            )
            parts = p.stdout.decode('utf-8', 'replace').strip().split('|')
            if len(parts) == 4:
                out['containers'].append({'name': n, 'restartCount': int(parts[0]), 'startedAt': parts[1], 'oomKilled': parts[2] == 'true', 'health': parts[3]})
        except Exception as e:  # noqa: BLE001
            out['containers'].append({'name': n, 'error': str(e)[:100]})

    # 7. lx 启用脚本顺序（只读 /lx/stats）
    _, stj, _ = http_req(GW + '/lx/stats', timeout=10)
    if isinstance(stj, dict):
        order = stj.get('order') or {}
        out['lxOrder'] = {k: len(v) for k, v in order.items()}
        active_ids = sorted(set(x for v in order.values() for x in v))
        out['lxActiveScriptCount'] = len(active_ids)
        out['lxActiveScriptIds'] = active_ids
        scripts_stat = stj.get('scripts') or []
        out['lxLoadedScripts'] = len(scripts_stat)
        out['lxReadyLoadedScripts'] = sum(1 for s in scripts_stat if s.get('status') == 'ready')

    # 汇总指标
    canon_full = sum(1 for r in out['e2eCanonical'] if r.get('fullTrackOk'))
    first_orig = sum(1 for r in out['searchFirstExact'] if r.get('originalFullTrackOk'))
    auth_alarms = sum(1 for r in out['e2eCanonical'] if r.get('authRequiredFalseAlarm')) + sum(
        1 for r in out['searchFirstExact'] if (r.get('resolveOfFirstExact') or {}).get('authRequiredFalseAlarm'))
    qj_full = sum(1 for r in out['qijieyaVsGksm'] if (r.get('stream') or {}).get('fullTrack'))
    out['summary'] = {
        'canonicalApiFullTrackOk': canon_full,
        'canonicalApiTotal': len(out['e2eCanonical']),
        'canonicalApiRate': round(canon_full * 100.0 / len(out['e2eCanonical']), 1),
        'firstExactOriginalFullTrackOk': first_orig,
        'firstExactTotal': len(out['searchFirstExact']),
        'firstExactRate': round(first_orig * 100.0 / len(out['searchFirstExact']), 1),
        'aggregateSidecarFullTrackOk': qj_full,
        'authRequiredFalseAlarms': auth_alarms,
    }
    print('###JSON###' + json.dumps(out, ensure_ascii=False))


if __name__ == '__main__':
    main()
