# -*- coding: utf-8 -*-
"""公网复验 AGPL /source/：页面 200、SHA256SUMS.txt 10 个文件全部 200 且 SHA256 匹配、包内 SOURCE_COMMIT == 打包时 HEAD。"""
import hashlib
import io
import json
import os
import ssl
import sys
import tarfile
import urllib.request
from pathlib import Path

ctx = ssl.create_default_context()
BASE = 'https://music.xyspace.asia'
EXPECTED_HEAD = sys.argv[1] if len(sys.argv) > 1 else '16da9f9f8401203fd81a519923881f49a597abfc'
OUT_JSON = Path(os.environ.get(
    'VERIFY_SOURCE_OUT',
    r'C:\Users\杨清\trackferry-upgrade\pickup-work\evidence\online\round3\verify_source_public.json',
))
OUT_JSON.parent.mkdir(parents=True, exist_ok=True)


def get(path, timeout=600):
    req = urllib.request.Request(
        BASE + path,
        headers={'User-Agent': 'Mozilla/5.0 PickUp-Source-Verify/1.0', 'Cache-Control': 'no-cache'},
    )
    with urllib.request.urlopen(req, timeout=timeout, context=ctx) as r:
        return r.status, dict(r.headers), r.read()


result = {'base': BASE, 'expectedHead': EXPECTED_HEAD, 'files': []}

st, hd, body = get('/source/')
html = body.decode('utf-8')
result['page'] = {
    'status': st,
    'contentType': hd.get('Content-Type'),
    'cacheControl': hd.get('Cache-Control'),
    'bytes': len(body),
    'hasTitle': '<title>拾音 PickUp' in html,
    'hasNoCommitHash': EXPECTED_HEAD not in html,
    'hasTenDownloadLinks': html.count('href="/source/files/') >= 10,
    'noCannotGet': 'Cannot GET' not in html,
}
assert st == 200 and result['page']['hasTitle'] and result['page']['hasNoCommitHash'] and result['page']['hasTenDownloadLinks'] and result['page']['noCannotGet'], 'source page check failed'
print('GET /source/ -> 200 OK, bytes=', len(body), 'hasNoCommitHash=True, links>=10', flush=True)

st2, hd2, sb = get('/source/files/SHA256SUMS.txt')
assert st2 == 200, f'SHA256SUMS status {st2}'
lines = [ln for ln in sb.decode('utf-8').splitlines() if ln.strip()]
result['sha256sumsStatus'] = st2
result['sha256sumsLines'] = len(lines)
assert len(lines) == 10, f'expected 10 lines, got {len(lines)}'

ok_all = True
front_bytes = None
for ln in lines:
    expected_sha, fn = ln.split('  ', 1)
    s, h, data = get('/source/files/' + fn)
    actual_sha = hashlib.sha256(data).hexdigest()
    ok = (s == 200 and actual_sha == expected_sha and len(data) > 0 and not data.startswith(b'<!DOCTYPE html>'))
    if not ok:
        ok_all = False
    rec = {
        'file': fn, 'http': s, 'contentType': h.get('Content-Type'), 'bytes': len(data),
        'expectedSha256': expected_sha, 'actualSha256': actual_sha, 'shaMatch': actual_sha == expected_sha,
    }
    result['files'].append(rec)
    print(f"{fn}: http={s} ct={h.get('Content-Type')} bytes={len(data)} sha_match={rec['shaMatch']}", flush=True)
    if fn == 'frontend-source.tar.gz':
        front_bytes = data

with tarfile.open(fileobj=io.BytesIO(front_bytes), mode='r:gz') as t:
    names = t.getnames()
    sc = t.extractfile('SOURCE_COMMIT').read().decode('utf-8').strip()
    bd_root = t.extractfile('BUILD_AND_DEPLOY.md').read()
    bd_tree = t.extractfile('deploy/agpl/BUILD_AND_DEPLOY.md').read()
    result['package'] = {
        'entries': len(names),
        'sourceCommitRaw': sc,
        'sourceCommit': sc.splitlines()[0],
        'sourceCommitMatchesExpected': sc.splitlines()[0] == EXPECTED_HEAD,
        'branchLine': sc.splitlines()[1] if len(sc.splitlines()) > 1 else '',
        'rootBdEqualsTreeBd': bd_root == bd_tree,
        'noNodeModules': not any('node_modules' in n for n in names),
        'noDist': not any(n.startswith('dist/') for n in names),
        'noEnvSecrets': not any(n.endswith('.env') and not n.endswith('.env.example') for n in names),
    }

result['allFilesVerified'] = ok_all and result['package']['sourceCommitMatchesExpected']
OUT_JSON.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
print('package SOURCE_COMMIT =', result['package']['sourceCommit'], 'match =', result['package']['sourceCommitMatchesExpected'], flush=True)
print('ALL_SOURCE_FILES_VERIFIED =', result['allFilesVerified'], flush=True)
sys.exit(0 if result['allFilesVerified'] else 1)
