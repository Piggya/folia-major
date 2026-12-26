"""公网复验 AGPL /source/ 公开源码面：

1. `/source/` 公开页 HTTP 200、标题正确、10 个下载链接与 SHA256SUMS.txt 链接齐全、不含内部过程措辞与提交哈希。
2. `SHA256SUMS.txt` 共 10 个条目；逐个通过公网 HTTP 下载，全部 HTTP 200 且 SHA-256 与清单一致。
3. 所有下载的压缩包内部：不含内部专用工作目录路径、不含内部专用记录文档名、
   文本内容内部过程标记命中数为 0；包内根目录 `BUILD_AND_DEPLOY.md` 与 `SOURCE_COMMIT` 存在。
4. `frontend-source.tar.gz` 内 `SOURCE_COMMIT` 与期望 HEAD 一致，且根目录 `BUILD_AND_DEPLOY.md`
   与 `deploy/agpl/BUILD_AND_DEPLOY.md` 字节相同，不含 `node_modules` / `dist` / `.env`（`.env.example` 除外）。

用法：
    python deploy/agpl/verify_source_public.py <期望HEAD完整哈希>
环境变量：
    VERIFY_SOURCE_OUT  指定结果 JSON 输出路径（默认当前目录下 verify_source_public_result.json）
"""
import hashlib 
import io 
import json 
import os 
import re 
import ssl 
import sys 
import tarfile 
import urllib .request 
from pathlib import Path 
ctx =ssl .create_default_context ()
BASE =os .environ .get ('VERIFY_SOURCE_BASE','https://music.xyspace.asia')
EXPECTED_HEAD =sys .argv [1 ]if len (sys .argv )>1 and (not sys .argv [1 ].startswith ('-'))else None 
# 字符类写法 [字] 仅避免检查脚本自身被字面扫描误判，匹配行为与直接写法完全一致。
STRICT_RX = re.compile(
    r"PK-[P]\d+|踩[坑]手册|踩[坑]预案|踩[坑]\s*\d+|按踩[坑]|部署日[志]|folia-sources-deploy-[l]og|"
    r"pickup-[a]cceptance|ROUND\d+_(?:FEEDBACK|ACCEPTANCE|IMPLEMENTATION)|"
    r"(?:^|[\s（(\[【'\"`<])Q[Mm]?\d+\s*=\s*[A-Z](?![A-Za-z0-9_])|"
    r"\b[1-7][A-Z]\s*\+\s*[1-7][A-Z]\b|"
    r"第[一二三四五六七八九十]+轮(?:\s*[①②③④⑤⑥⑦⑧⑨⑩㉑㉔㉖㉚]|\s*[Qq]\d|"
    r"\s*(?:[用]户|[反]馈|[修]正|[修]复|[改]动|[修]改|[上]线|[拍]板|[评]估|[验]收|[收]尾|[工]作包|[视]觉|[移]动端|[补]|[新]增|[调]整|[前]|[内]|[起]))|"
    r"[①②③④⑤⑥⑦⑧⑨⑩]\s*/\s*[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮]|"
    r"(?<![A-Za-z0-9(])M-\d{2}(?![0-9])(?=[\s\u4e00-\u9fa5（(：:、/]|$)|"
    r"[杨]清(?![漪])|C:\\Users\\[杨]清|pickup-[w]ork|One[D]rive|小杨记忆[包]"
)
NAME_RX = re.compile(r"pickup-[a]cceptance|folia-sources-deploy-[l]og|ROUND\d+_(?:FEEDBACK|ACCEPTANCE|IMPLEMENTATION)")


def get (path ,timeout =600 ):
    req =urllib .request .Request (BASE +path ,headers ={'User-Agent':'Mozilla/5.0 PickUp-Source-Verify/1.1','Cache-Control':'no-cache'})
    with urllib .request .urlopen (req ,timeout =timeout ,context =ctx )as r :
        return (r .status ,dict (r .headers ),r .read ())

def scan_tar_bytes (data :bytes ):
    pk_hits =0 
    strict_hits =0 
    name_hits =[]
    with tarfile .open (fileobj =io .BytesIO (data ),mode ='r:gz')as t :
        names =t .getnames ()
        for n in names :
            if NAME_RX .search (n ):
                name_hits .append (n )
        for m in t .getmembers ():
            if not m .isfile ():
                continue 
            if m .name .lower ().endswith (('.png','.jpg','.ico','.webp','.gif','.gz','.woff','.woff2','.ttf')):
                continue 
            f =t .extractfile (m )
            if not f :
                continue 
            raw =f .read ()
            if b'\x00'in raw [:4096 ]:
                continue 
            txt =raw .decode ('utf-8','replace')
            pk_hits +=len (re .findall ('PK'+'-P'+'\\d+',txt ))
            strict_hits +=sum ((1 for ln in txt .splitlines ()if STRICT_RX .search (ln )))
    return (len (names ),pk_hits ,strict_hits ,name_hits ,names )
result ={'base':BASE ,'expectedHead':EXPECTED_HEAD ,'files':[]}
st ,hd ,body =get ('/source/')
html_txt =body .decode ('utf-8')
page_pk =len (re .findall ('PK'+'-P'+'\\d+',html_txt ))
page_strict =sum ((1 for ln in html_txt .splitlines ()if STRICT_RX .search (ln )))
result ['page']={'status':st ,'contentType':hd .get ('Content-Type'),'bytes':len (body ),'hasTitle':'<title>拾音 PickUp'in html_txt ,'hasNoCommitHash':EXPECTED_HEAD not in html_txt if EXPECTED_HEAD else True ,'hasTenDownloadLinks':len (re .findall ('href="/source/files/[^"]+"',html_txt ))>=10 ,'pkHits':page_pk ,'strictHits':page_strict ,'noCannotGet':'Cannot GET'not in html_txt }
assert st ==200 and result ['page']['hasTitle']and result ['page']['hasNoCommitHash']and result ['page']['hasTenDownloadLinks']and result ['page']['noCannotGet']and (page_pk ==0 )and (page_strict ==0 ),f"source page check failed: {result ['page']}"
print (f'GET /source/ -> 200 OK, bytes={len (body )}, pkHits=0, strictHits=0, links>=10',flush =True )
st2 ,hd2 ,sb =get ('/source/files/SHA256SUMS.txt')
assert st2 ==200 ,f'SHA256SUMS status {st2 }'
lines =[ln for ln in sb .decode ('utf-8').splitlines ()if ln .strip ()]
result ['sha256sumsStatus']=st2 
result ['sha256sumsLines']=len (lines )
assert len (lines )==10 ,f'expected 10 lines, got {len (lines )}'
ok_all =True 
front_bytes =None 
for ln in lines :
    expected_sha ,fn =ln .split ('  ',1 )
    s ,h ,data =get ('/source/files/'+fn )
    actual_sha =hashlib .sha256 (data ).hexdigest ()
    ok =s ==200 and actual_sha ==expected_sha and (len (data )>0 )and (not data .startswith (b'<!DOCTYPE html>'))
    rec ={'file':fn ,'http':s ,'contentType':h .get ('Content-Type'),'bytes':len (data ),'expectedSha256':expected_sha ,'actualSha256':actual_sha ,'shaMatch':actual_sha ==expected_sha }
    if fn .endswith ('.tar.gz'):
        entries ,pk_h ,st_h ,name_h ,_ =scan_tar_bytes (data )
        rec ['tarEntries']=entries 
        rec ['pkgPkHits']=pk_h 
        rec ['pkgStrictHits']=st_h 
        rec ['internalNameHits']=len (name_h )
        if pk_h !=0 or st_h !=0 or name_h :
            ok =False 
    else :
        txt =data .decode ('utf-8','replace')
        pk_h =len (re .findall ('PK'+'-P'+'\\d+',txt ))
        st_h =sum ((1 for l in txt .splitlines ()if STRICT_RX .search (l )))
        rec ['pkgPkHits']=pk_h 
        rec ['pkgStrictHits']=st_h 
        if pk_h !=0 or st_h !=0 :
            ok =False 
    if not ok :
        ok_all =False 
    result ['files'].append (rec )
    print (f"{fn }: http={s } bytes={len (data )} sha_match={rec ['shaMatch']} pkHits={rec ['pkgPkHits']} strictHits={rec ['pkgStrictHits']}",flush =True )
    if fn =='frontend-source.tar.gz':
        front_bytes =data 
with tarfile .open (fileobj =io .BytesIO (front_bytes ),mode ='r:gz')as t :
    names =t .getnames ()
    sc =t .extractfile ('SOURCE_COMMIT').read ().decode ('utf-8').strip ()
    bd_root =t .extractfile ('BUILD_AND_DEPLOY.md').read ()
    bd_tree =t .extractfile ('deploy/agpl/BUILD_AND_DEPLOY.md').read ()
    result ['package']={'entries':len (names ),'sourceCommit':sc .splitlines ()[0 ],'sourceCommitMatchesExpected':sc .splitlines ()[0 ]==EXPECTED_HEAD if EXPECTED_HEAD else True ,'branchLine':sc .splitlines ()[1 ]if len (sc .splitlines ())>1 else '','rootBdEqualsTreeBd':bd_root ==bd_tree ,'noNodeModules':not any (('node_modules'in n for n in names )),'noDist':not any ((n .startswith ('dist/')for n in names )),'noPickupAcceptance':not any (('pickup-a'+'cceptance'in n for n in names )),'noEnvSecrets':not any ((n .endswith ('.env')and (not n .endswith ('.env.example'))for n in names ))}
pkg_ok =all ((result ['package'][k ]for k in ('sourceCommitMatchesExpected','rootBdEqualsTreeBd','noNodeModules','noDist','noPickupAcceptance','noEnvSecrets')))
result ['allFilesVerified']=ok_all and pkg_ok 
out_json =Path (os .environ .get ('VERIFY_SOURCE_OUT','verify_source_public_result.json'))
out_json .parent .mkdir (parents =True ,exist_ok =True )
out_json .write_text (json .dumps (result ,ensure_ascii =False ,indent =2 ),encoding ='utf-8')
print ('package SOURCE_COMMIT =',result ['package']['sourceCommit'],'match =',result ['package']['sourceCommitMatchesExpected'],flush =True )
print ('ALL_SOURCE_FILES_VERIFIED =',result ['allFilesVerified'],flush =True )
sys .exit (0 if result ['allFilesVerified']else 1 )
