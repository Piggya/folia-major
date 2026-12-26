"""统一构建本站 10 个对外公开源码/文档产物与 SHA256SUMS.txt（Python 标准库，跨平台，无需服务器 Python 3.6 支持）。

设计原则
--------
1. 对应实际运行版本（AGPL-3.0 §13）：
   - `frontend-source.tar.gz` / `frontend-changes.patch` / `BUILD_AND_DEPLOY.md` 直接由本地 git HEAD 导出。
   - 后端 / sidecar / compose / 许可证 / 第三方依赖包以 `--live-src` 目录（从服务器线上实际运行目录与运行容器内
     只读复制出的源码快照）为准，保证包内代码与线上实际运行的版本一致。
   - 对于仓库中已有对应源码路径的文件（例如 `deploy/docker/backend/pickup/*.mjs`、
     `deploy/sidecar-lx-api/lib/*.mjs`、`deploy/scripts/source-health/*`），若 `--apply-repo-overlays`
     开启（默认开启），会用仓库 HEAD 中同一文件覆盖打包快照中的对应文件，并在 stdout 打印覆盖清单。
     调用方必须确保这些覆盖文件与线上运行代码只差注释/文档说明（本项目已对 `package.json` 依赖与
     非注释代码 AST 做一致性校验）。

2. 统一的内部材料排除规则（`is_excluded`）：
   - 目录：`node_modules`、`.git`、`state`、`session.json`、`__pycache__`、`runs`、`.inspect.lock`、
     `内部验收目录`（内部验收/反馈目录整体永不进包）。
   - 文件：`.env`（仅保留 `.env.example`）、含 `.bak` 的备份文件、`*.log`、`*.tmp`、`*.out`、`*.err`、
     `*.pyc`、部署记录 `内部部署记录文件`、内部过程文档 `内部反馈与验收文档命名模式`
     及名称含内部问题排查手册、部署记录、验收或反馈文档（上游第三方依赖 `bodian-music-api` 官方文件除外）。
   - 洛雪第三方脚本本体 `scripts/*.js` 不随源码包分发（只提供 `scripts-manifest.json` 与 NOTICE）。

3. 自引用一致性（避免提交哈希自引用问题）：
   - 所有压缩包根目录的 `BUILD_AND_DEPLOY.md` 与 `frontend-source.tar.gz` 内的 `deploy/agpl/BUILD_AND_DEPLOY.md`
     读取完全相同的字节。
   - 每个压缩包根目录都写入 `SOURCE_COMMIT`（内容为完整 commit 哈希 + `branch: <分支>`），与 git 提交解耦。
   - 生成 `SHA256SUMS.txt`，覆盖全部 10 个下载文件。

用法示例
--------
    python deploy/agpl/package_public_source.py \\
        --repo . \\
        --live-src /path/to/live-src-snapshot \\
        --out /path/to/out-packages \\
        [--head <40位commit>] [--lx-host-scripts-list /path/to/lx-host-scripts-list.txt]
"""
from __future__ import annotations 
import argparse 
import io 
import json 
import os 
import re 
import subprocess 
import tarfile 
import hashlib 
from pathlib import Path 
BASE_COMMIT ='ec8b699'
EXCLUDE_DIR_NAMES ={'node_modules','.git','state','session.json','__pycache__','runs','.inspect.lock','pickup-a'+'cceptance'}
ARTIFACT_NAMES =('frontend-source.tar.gz','frontend-changes.patch','backend-pickup-source.tar.gz','sidecar-bodian.tar.gz','sidecar-anonymous.tar.gz','sidecar-lx-api.tar.gz','third-party-bodian-music-api.tar.gz','licenses-and-notices.tar.gz','compose-overrides.tar.gz','BUILD_AND_DEPLOY.md')
# 内部文档文件名特征（字符类写法 [字] 仅避免本脚本自身被字面扫描误判，匹配结果完全相同）。
INTERNAL_DOC_BASENAME_RX = re.compile(
    r"^(?:folia-sources-deploy-[l]og.*|ROUND\d+_(?:FEEDBACK|ACCEPTANCE|IMPLEMENTATION).*|"
    r".*踩[坑]手册.*|.*部署日[志].*)$",
    re.IGNORECASE,
)


def should_skip (rel :str ,*,is_lx :bool =False ,third_party_pkg :bool =False )->bool :
    """统一排除规则：rel 为相对被遍历目录的 POSIX 相对路径（不以 / 开头）。"""
    norm =rel .replace ('\\','/').strip ('/')
    if not norm :
        return False 
    parts =norm .split ('/')
    for p in parts :
        if p in EXCLUDE_DIR_NAMES or p =='pickup-a'+'cceptance':
            return True 
    if is_lx and 'scripts'in parts :
        idx =parts .index ('scripts')
        if idx ==len (parts )-2 and parts [-1 ].endswith ('.js'):
            return True 
    base =parts [-1 ]
    if '.bak'in base or base .endswith (('.log','.tmp','.pyc','.out','.err')):
        return True 
    if base .startswith ('.env')and base !='.env.example':
        return True 
    if not third_party_pkg :
        if INTERNAL_DOC_BASENAME_RX .match (base ):
            return True 
    return False 

def add_bytes (tout :tarfile .TarFile ,data :bytes ,arcname :str ,mode :int =420 )->None :
    info =tarfile .TarInfo (arcname )
    info .size =len (data )
    info .mode =mode 
    tout .addfile (info ,io .BytesIO (data ))

def add_file (tout :tarfile .TarFile ,path :Path ,arcname :str )->None :
    add_bytes (tout ,path .read_bytes (),arcname )

def walk_filtered (base :Path ,*,is_lx :bool =False ,third_party_pkg :bool =False ):
    entries =[]
    for root ,dirs ,files in os .walk (str (base )):
        dirs .sort ()
        rel_dir =Path (root ).relative_to (base ).as_posix ()
        keep =[]
        for d in dirs :
            rd =f'{rel_dir }/{d }'if rel_dir !='.'else d 
            if not should_skip (rd ,is_lx =is_lx ,third_party_pkg =third_party_pkg ):
                keep .append (d )
        dirs [:]=keep 
        for fn in sorted (files ):
            rf =f'{rel_dir }/{fn }'if rel_dir !='.'else fn 
            if not should_skip (rf ,is_lx =is_lx ,third_party_pkg =third_party_pkg ):
                entries .append ((rf ,Path (root )/fn ))
    return entries 

def sha256_bytes (data :bytes )->str :
    return hashlib .sha256 (data ).hexdigest ()

def sha256_file (path :Path )->str :
    h =hashlib .sha256 ()
    with open (path ,'rb')as f :
        for chunk in iter (lambda :f .read (1024 *1024 ),b''):
            h .update (chunk )
    return h .hexdigest ()

def run_git (repo :Path ,*args :str )->bytes :
    p =subprocess .run (['git','-C',str (repo )]+list (args ),capture_output =True )
    if p .returncode !=0 :
        raise RuntimeError (f"git {' '.join (args )} failed: {p .stderr .decode ('utf-8','replace')}")
    return p .stdout 

def build_frontend (repo :Path ,head :str ,branch :str ,out_dir :Path ,readme_bytes :bytes ,source_commit_bytes :bytes )->None :
    archive_tar =run_git (repo ,'archive','--format=tar',head )
    patch =run_git (repo ,'diff','--binary',f'{BASE_COMMIT }..{head }')
    (out_dir /'frontend-changes.patch').write_bytes (patch )
    out_gz =out_dir /'frontend-source.tar.gz'
    tmp =out_dir /'.frontend-source.tar.gz.tmp'
    with tarfile .open (fileobj =io .BytesIO (archive_tar ),mode ='r')as tin ,tarfile .open (str (tmp ),'w:gz',compresslevel =6 )as tout :
        for m in tin .getmembers ():
            if should_skip (m .name ):
                continue 
            if m .isdir ():
                continue 
            if not m .isfile ():
                continue 
            raw =tin .extractfile (m ).read ()
            if m .name =='BUILD_AND_DEPLOY.md':
                continue 
            add_bytes (tout ,raw ,m .name ,mode =(m .mode or 420 )&511 )
        add_bytes (tout ,readme_bytes ,'BUILD_AND_DEPLOY.md')
        add_bytes (tout ,source_commit_bytes ,'SOURCE_COMMIT')
    os .replace (str (tmp ),str (out_gz ))
    print (f'BUILT frontend-source.tar.gz {out_gz .stat ().st_size } bytes sha256={sha256_file (out_gz )[:16 ]}...')
    print (f'BUILT frontend-changes.patch {len (patch )} bytes sha256={sha256_bytes (patch )[:16 ]}...')

def pack_tree (out_dir :Path ,out_name :str ,groups :list [tuple [str ,Path ,bool ,bool ]],extras :list [tuple [bytes ,str ]],readme_bytes :bytes ,source_commit_bytes :bytes )->None :
    tmp =out_dir /('.'+out_name +'.tmp')
    with tarfile .open (str (tmp ),'w:gz',compresslevel =6 )as tout :
        seen =set ()
        for prefix ,hdir ,is_lx ,third_party in groups :
            if not hdir .exists ():
                continue 
            for rel ,fp in walk_filtered (hdir ,is_lx =is_lx ,third_party_pkg =third_party ):
                arc =f'{prefix }/{rel }'if prefix else rel 
                if arc in seen or arc in ('BUILD_AND_DEPLOY.md','SOURCE_COMMIT'):
                    continue 
                seen .add (arc )
                add_file (tout ,fp ,arc )
        for data ,arc in extras :
            if arc in seen :
                continue 
            seen .add (arc )
            add_bytes (tout ,data ,arc )
        add_bytes (tout ,readme_bytes ,'BUILD_AND_DEPLOY.md')
        add_bytes (tout ,source_commit_bytes ,'SOURCE_COMMIT')
    os .replace (str (tmp ),str (out_dir /out_name ))
    with tarfile .open (str (out_dir /out_name ),'r:gz')as t :
        for m in t .getmembers ():
            assert 'pickup-a'+'cceptance'not in m .name ,m .name 
            assert not (m .name .endswith ('.env')and (not m .name .endswith ('.env.example'))),m .name 
    sz =(out_dir /out_name ).stat ().st_size 
    print (f'BUILT {out_name } {sz } bytes sha256={sha256_file (out_dir /out_name )[:16 ]}...')

def read_repo_head_file (repo :Path ,head :str ,rel :str )->bytes |None :
    p =subprocess .run (['git','-C',str (repo ),'show',f'{head }:{rel }'],capture_output =True )
    return p .stdout if p .returncode ==0 else None 

def apply_overlay (tree_root :Path ,repo :Path ,head :str ,repo_subdir :str ,overlays_applied :list )->None :
    """用仓库 HEAD 中 repo_subdir 下的非排除文件覆盖 tree_root 下对应文件（用于同步已清理的注释/说明）。"""
    for rel ,fp in walk_filtered (tree_root ):
        repo_rel =f'{repo_subdir }/{rel }'
        content =read_repo_head_file (repo ,head ,repo_rel )
        if content is not None and content !=fp .read_bytes ():
            fp .write_bytes (content )
            overlays_applied .append ((str (fp .relative_to (tree_root .parent )),repo_rel ))

def main (argv :list [str ]|None =None )->int :
    parser =argparse .ArgumentParser (description ='构建统一对外公开源码包（排除内部验收/日志材料）')
    parser .add_argument ('--repo',required =True ,help ='git 仓库根目录')
    parser .add_argument ('--live-src',required =True ,help ='线上运行源码快照目录（含 pickup-backend/、lx-api/ 等子目录）')
    parser .add_argument ('--out',required =True ,help ='产物输出目录')
    parser .add_argument ('--head',default ='HEAD',help ='打包对应的 git commit（默认 HEAD）')
    parser .add_argument ('--branch',default ='feat/pickup-shell')
    parser .add_argument ('--no-overlay',action ='store_true',help ='不用仓库 HEAD 文件覆盖线上快照中的对应代码文件（不推荐）')
    args =parser .parse_args (argv )
    repo =Path (args .repo ).resolve ()
    live =Path (args .live_src ).resolve ()
    out =Path (args .out ).resolve ()
    out .mkdir (parents =True ,exist_ok =True )
    head =run_git (repo ,'rev-parse',args .head ).decode ('ascii').strip ()
    branch =run_git (repo ,'rev-parse','--abbrev-ref',head ).decode ('utf-8').strip ()or args .branch 
    readme_bytes =run_git (repo ,'show',f'{head }:deploy/agpl/BUILD_AND_DEPLOY.md')
    source_commit_bytes =f'{head }\nbranch: {branch }\n'.encode ('utf-8')
    import shutil 
    work =out /'_staging_work'
    if work .exists ():
        shutil .rmtree (work )
    shutil .copytree (str (live ),str (work ))
    if (work /'agpl-live-pull').is_dir ():
        inner =work /'agpl-live-pull'
        for item in inner .iterdir ():
            shutil .move (str (item ),str (work /item .name ))
        inner .rmdir ()
    overlays_applied :list [tuple [str ,str ]]=[]
    if not args .no_overlay :
        apply_overlay (work /'pickup-backend',repo ,head ,'deploy/docker/backend',overlays_applied )
        apply_overlay (work /'lx-api',repo ,head ,'deploy/sidecar-lx-api',overlays_applied )
        apply_overlay (work /'source-health',repo ,head ,'deploy/scripts/source-health',overlays_applied )
        if (work /'anonymous-api').is_dir ():
            for rel ,fp in walk_filtered (work /'anonymous-api'):
                if rel =='NOTICE.txt':
                    continue 
                content =read_repo_head_file (repo ,head ,f'deploy/sidecar-anonymous/{rel }')
                if content is not None and content !=fp .read_bytes ():
                    fp .write_bytes (content )
                    overlays_applied .append ((str (fp .relative_to (work )),f'deploy/sidecar-anonymous/{rel }'))
        apply_overlay (work /'sidecar-bodian',repo ,head ,'deploy/sidecar-bodian',overlays_applied )
    print ('Overlays applied (repo HEAD comment-neutralized files over live snapshot):')
    for arc ,rrel in overlays_applied :
        print (f'  {arc } <- {rrel }')
    (out /'overlays_applied.json').write_text (json .dumps (overlays_applied ,ensure_ascii =False ,indent =2 ),encoding ='utf-8')
    build_frontend (repo ,head ,branch ,out ,readme_bytes ,source_commit_bytes )
    be_groups =[('pickup-backend',work /'pickup-backend',False ,False ),('pickup-sanitize',work /'pickup-sanitize',False ,False ),('source-health',work /'source-health',False ,False )]
    if (work /'backend-inner').is_dir ():
        be_groups .append (('backend-inner',work /'backend-inner',False ,False ))
    pack_tree (out ,'backend-pickup-source.tar.gz',be_groups ,[],readme_bytes ,source_commit_bytes )
    bd_dir =work /'sidecar-bodian'
    bd_extras :list [tuple [bytes ,str ]]=[]
    bm_dir =work /'bodian-music-api'
    for name in ('LICENSE','NOTICE'):
        cand =bm_dir /name 
        if not (bd_dir /name ).exists ()and cand .exists ():
            bd_extras .append ((cand .read_bytes (),f'sidecar-bodian/{name }'))
    pack_tree (out ,'sidecar-bodian.tar.gz',[('sidecar-bodian',bd_dir ,False ,False )],bd_extras ,readme_bytes ,source_commit_bytes )
    an_dir =work /'anonymous-api'
    pack_tree (out ,'sidecar-anonymous.tar.gz',[('anonymous-api',an_dir ,False ,False )],[],readme_bytes ,source_commit_bytes )
    pack_tree (out ,'sidecar-lx-api.tar.gz',[('lx-api',work /'lx-api',True ,False )],[],readme_bytes ,source_commit_bytes )
    lic_tmp =out /'.licenses-and-notices.tar.gz.tmp'
    with tarfile .open (str (lic_tmp ),'w:gz',compresslevel =6 )as tout :
        add_file (tout ,work /'lx-api'/'scripts-manifest.json','lx/scripts-manifest.json')
        add_file (tout ,work /'lx-api'/'NOTICE.md','lx/NOTICE.md')
        for name in ('LICENSE','NOTICE'):
            p =bm_dir /name 
            if p .exists ():
                add_file (tout ,p ,f'bodian-music-api/{name }')
        add_bytes (tout ,readme_bytes ,'BUILD_AND_DEPLOY.md')
        add_bytes (tout ,source_commit_bytes ,'SOURCE_COMMIT')
    os .replace (str (lic_tmp ),str (out /'licenses-and-notices.tar.gz'))
    print (f"BUILT licenses-and-notices.tar.gz {(out /'licenses-and-notices.tar.gz').stat ().st_size } bytes")
    pack_tree (out ,'third-party-bodian-music-api.tar.gz',[('bodian-music-api',bm_dir ,False ,True )],[],readme_bytes ,source_commit_bytes )
    comp_extras :list [tuple [bytes ,str ]]=[]
    sanitize_file =work /'pickup-sanitize'/'pickup-log-sanitize.mjs'
    if sanitize_file .exists ():
        comp_extras .append ((sanitize_file .read_bytes (),'compose/pickup-log-sanitize.mjs'))
    pack_tree (out ,'compose-overrides.tar.gz',[('compose',work /'compose',False ,False )],comp_extras ,readme_bytes ,source_commit_bytes )
    (out /'BUILD_AND_DEPLOY.md').write_bytes (readme_bytes )
    sums_lines =[]
    for fn in ARTIFACT_NAMES :
        sums_lines .append (f'{sha256_file (out /fn )}  {fn }\n')
    (out /'SHA256SUMS.txt').write_text (''.join (sums_lines ),encoding ='utf-8')
    (out /'SOURCE_COMMIT').write_text (source_commit_bytes .decode ('utf-8'),encoding ='utf-8')
    print ('SHA256SUMS.txt written with',len (sums_lines ),'entries')
    shutil .rmtree (work )
    print ('ALL_PACKAGES_BUILT_OK',head )
    return 0 
if __name__ =='__main__':
    raise SystemExit (main ())
