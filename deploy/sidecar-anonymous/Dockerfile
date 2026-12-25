FROM node:20-alpine
WORKDIR /app

# 只带运行时需要的东西：没有依赖（全部用 Node 自带能力）。
COPY package.json ./
COPY server.mjs web.mjs ./
COPY lib ./lib

ENV NODE_ENV=production \
    PORT=3000 \
    NODE_OPTIONS=--max-old-space-size=48

EXPOSE 3000
USER node

# busybox wget 只占约 1MB；另起 node -e 在 64MiB 容器里会因 cgroup OOM 退出 137，导致服务健康却被判 unhealthy
HEALTHCHECK --interval=20s --timeout=5s --retries=10 --start-period=5s \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/healthz

CMD ["node", "server.mjs"]
