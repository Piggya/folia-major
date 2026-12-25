FROM node:20-alpine
WORKDIR /app

COPY package.json ./
COPY server.mjs web.mjs platform-best-order.json scripts-manifest.json NOTICE.md ./
COPY lib ./lib
COPY scripts ./scripts
COPY runtime-disabled-scripts.json ./runtime-disabled-scripts.json

ENV NODE_ENV=production \
    PORT=3000 \
    NODE_OPTIONS="--max-old-space-size=56"

EXPOSE 3000
USER node

HEALTHCHECK --interval=20s --timeout=5s --retries=10 --start-period=20s \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/healthz

CMD ["node", "server.mjs"]
