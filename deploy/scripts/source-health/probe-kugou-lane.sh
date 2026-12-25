#!/usr/bin/env bash
# 只读：验证「酷狗公开取流」这条通道是否被上游风控（20028 验证）
# 安全改写（2026-12-25 收尾）：改为在宿主机用 curl + python3 执行，绝不 docker exec node 进 64MiB sidecar（PK-P40）
set +e
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36"
KW_ENC=$(python3 -c "import urllib.parse;print(urllib.parse.quote('夜空中最亮的星 逃跑计划'))")

echo "=== 1) 经本机 gateway 反代 kugou-api 匿名搜索（不带任何 Authorization/cookie） ==="
SEARCH_JSON=$(curl -s -m 15 -A "$UA" "http://127.0.0.1:18080/kugou/search?keywords=${KW_ENC}&page=1&pagesize=3")
echo "$SEARCH_JSON" | python3 -c "
import sys, json
d = json.load(sys.stdin)
items = (d.get('data') or {}).get('lists') or (d.get('data') or {}).get('songs') or []
print('search hits:', len(items))
for it in items[:2]:
    print('  title=%s hash=%s privilege=%s' % (it.get('OriSongName') or it.get('songname'), it.get('FileHash') or it.get('hash'), it.get('privilege')))
"
HASH=$(echo "$SEARCH_JSON" | python3 -c "import sys,json; d=json.load(sys.stdin); l=(d.get('data') or {}).get('lists') or []; print((l[0].get('FileHash') or l[0].get('hash')) if l else '')" 2>/dev/null)
if [ -z "$HASH" ]; then
  # 退化：用已知公开测试 hash（夜空中最亮的星）
  HASH="766877C1D3DD28BE7546506922EA17D7"
fi
echo
echo "=== 2) 官方 /song/url（经 gateway /kugou 反代，匿名） ==="
curl -s -m 15 -A "$UA" "http://127.0.0.1:18080/kugou/song/url?hash=${HASH}&quality=128" | python3 -c "
import sys, json
d = json.load(sys.stdin)
print('status=%s errcode=%s error=%s' % (d.get('status'), d.get('errcode'), d.get('error')))
body = d.get('data')
print('data keys:', list(body.keys()) if isinstance(body, dict) else type(body).__name__)
"
echo
echo "=== 3) kugou-api 最近日志里的 20028 / 验证 关键字（只读 docker logs） ==="
docker logs --tail 120 folia-kugou-api-1 2>&1 | grep -oE '20028|验证' | sort | uniq -c | head -20
echo
echo "=== 4) 酷狗移动端公开接口（anonymous sidecar 用的那条）宿主机直连对照：同一个 hash ==="
curl -s -m 10 -A "$UA" -e "http://m.kugou.com/" "http://m.kugou.com/app/i/getSongInfo.php?cmd=playInfo&hash=${HASH}" | python3 -c "
import sys, json
d = json.load(sys.stdin)
print('mobile playInfo -> hasUrl=%s status=%s errcode=%s privilege=%s' % (bool(d.get('url')), d.get('status'), d.get('errcode'), d.get('privilege')))
"
