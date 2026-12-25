# 波点音源 sidecar 镜像
#
# 基础镜像用服务器上已有的 papersman/folia-kugou-api（内含 Node v24 + npm），
# 因为 bodian-music-api@0.1.2 要求 node >= 24，而 Docker Hub 此刻从这台机器拉不动。
FROM papersman/folia-kugou-api:latest
USER root
WORKDIR /srv

# 波点客户端：npm 包 bodian-music-api（AGPL-3.0，Mintcolour 维护）与它的依赖 qrcode。版本钉死。
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund --registry=https://registry.npmmirror.com \
    && npm cache clean --force

COPY server.mjs web.mjs ./
COPY lib ./lib

# 登录态与设备号只存在这个卷里（0600），不下发到前端。
RUN mkdir -p /srv/state && chown -R node:node /srv
VOLUME ["/srv/state"]

ENV NODE_ENV=production \
    PORT=3000 \
    NODE_OPTIONS=--max-old-space-size=64 \
    BODIAN_STATE_DIR=/srv/state

EXPOSE 3000
ENTRYPOINT []

HEALTHCHECK --interval=20s --timeout=5s --retries=10 --start-period=5s \
  CMD node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

USER node
CMD ["node", "server.mjs"]
