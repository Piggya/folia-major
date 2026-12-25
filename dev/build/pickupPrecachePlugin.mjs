// dev/build/pickupPrecachePlugin.mjs
// 拾音 PickUp 新壳的 workbox precache 裁剪（第一段落地）：
// - 生成期（generateBundle）把 Rollup 产物依赖图（每个 chunk 的静态 imports / dynamicImports / 所属 CSS / 资源）
//   写入 node_modules/.cache/pickup-precache-graph.json；
// - VitePWA 在 closeBundle 里调 workbox generateSW 时，用 manifestTransforms 按依赖图算白名单：
//   只保留 index.html 入口闭包（main → bootstrap → PickUpShell 新壳）与 Folia classic 沉浸歌词层所需的 chunk/CSS，
//   其余重型视觉模式（three / pixi / diorama / ICU 词典等懒加载 chunk）、其他入口 html 一律移出 precache，
//   由浏览器 HTTP 缓存按需加载（/assets 带 content hash，部署段加 immutable 长缓存）。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const PICKUP_PRECACHE_GRAPH_FILE = 'pickup-precache-graph.json';

// 新壳运行时必须预缓存的懒加载种子：按源码路径识别，不依赖带 hash 的产物文件名。
// - src/bootstrap.tsx：index.tsx 里 void import('./bootstrap') 的动态入口；
// - src/components/pickup/：App.tsx 里 lazy(() => import('./components/pickup/PickUpShell')) 的新壳整包；
// - src/components/visualizer/classic/：沉浸歌词层挂载的 classic 渲染器（React.lazy(() => import('./Visualizer'))）。
const SEED_MODULE_MARKERS = [
    '/src/bootstrap.tsx',
    '/src/components/pickup/',
    '/src/components/visualizer/classic/',
];

const normalize = (p) => String(p ?? '').replace(/\\/g, '/');

export const resolvePickupPrecacheGraphPath = (rootDir) =>
    path.join(rootDir, 'node_modules', '.cache', PICKUP_PRECACHE_GRAPH_FILE);

/**
 * Vite 插件：generateBundle 阶段抓取产物依赖图并落盘（不进 dist，只给 manifestTransforms 用）。
 * @param {string} [rootDir]
 */
export function pickupPrecacheGraphPlugin(rootDir = path.resolve(__dirname, '../..')) {
    const graphPath = resolvePickupPrecacheGraphPath(rootDir);
    return {
        name: 'pickup-precache-graph',
        apply: 'build',
        generateBundle(_options, bundle) {
            const chunks = {};
            for (const [fileName, output] of Object.entries(bundle)) {
                if (!output || output.type !== 'chunk') continue;
                const meta = output.viteMetadata;
                const moduleIds = (output.moduleIds ?? []).map(normalize);
                chunks[normalize(fileName)] = {
                    isEntry: Boolean(output.isEntry),
                    name: output.name ?? '',
                    facadeModuleId: normalize(output.facadeModuleId),
                    imports: (output.imports ?? []).map(normalize),
                    dynamicImports: (output.dynamicImports ?? []).map(normalize),
                    css: meta ? [...meta.importedCss].map(normalize) : [],
                    assets: meta ? [...meta.importedAssets].map(normalize) : [],
                    seed: SEED_MODULE_MARKERS.some(marker => moduleIds.some(id => id.includes(marker))),
                };
            }
            fs.mkdirSync(path.dirname(graphPath), { recursive: true });
            fs.writeFileSync(
                graphPath,
                JSON.stringify({ generatedAt: new Date().toISOString(), chunks }, null, 1),
                'utf8',
            );
        },
    };
}

/**
 * 按依赖图计算 precache 白名单（index.html 入口 + bootstrap + 新壳 + classic 渲染器的静态闭包）。
 * @param {{ chunks: Record<string, any> }} graph
 * @returns {Set<string>}
 */
export function resolvePickupPrecacheWhitelist(graph) {
    const chunks = graph?.chunks ?? {};
    const keep = new Set(['index.html', 'registerSW.js', 'icon.svg', 'favicon.ico', 'favicon-16x16.png', 'favicon-32x32.png', 'favicon-48x48.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'manifest.webmanifest']);
    const visited = new Set();
    const queue = [];

    const enqueue = (file) => {
        const key = normalize(file);
        if (chunks[key] && !visited.has(key)) {
            visited.add(key);
            queue.push(key);
        }
    };

    for (const [file, info] of Object.entries(chunks)) {
        const isMainEntry = info.isEntry && (info.name === 'main' || /(^|\/)index\.html$/.test(info.facadeModuleId));
        if (isMainEntry || info.seed) enqueue(file);
    }

    while (queue.length > 0) {
        const cur = queue.shift();
        const info = chunks[cur];
        keep.add(cur);
        for (const css of info.css) keep.add(css);
        for (const asset of info.assets) keep.add(asset);
        for (const imp of info.imports) enqueue(imp);
    }

    return keep;
}

/**
 * workbox.manifestTransforms 的一项：把不在白名单里的预缓存条目移出 precache。
 * @param {string} [rootDir]
 */
export function pickupPrecacheManifestTransform(rootDir = path.resolve(__dirname, '../..')) {
    const graphPath = resolvePickupPrecacheGraphPath(rootDir);
    return (manifestEntries) => {
        if (!fs.existsSync(graphPath)) {
            return {
                manifest: manifestEntries,
                warnings: [`[pickup-precache] ${PICKUP_PRECACHE_GRAPH_FILE} not found; precache left untouched`],
            };
        }
        const graph = JSON.parse(fs.readFileSync(graphPath, 'utf8'));
        const keep = resolvePickupPrecacheWhitelist(graph);
        const kept = [];
        const dropped = [];
        for (const entry of manifestEntries) {
            const url = normalize(entry.url).replace(/^\//, '');
            if (keep.has(url)) kept.push(entry);
            else dropped.push(url);
        }
        return {
            manifest: kept,
            warnings: [
                `[pickup-precache] kept ${kept.length}/${manifestEntries.length} precache entries, dropped ${dropped.length} (lazy visualizer/ICU/three/pixi chunks, other entry html, unused css)`,
            ],
        };
    };
}
