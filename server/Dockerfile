# Tensora API + website. Build from the repository root (the folder that contains server/ and web/):
#   docker build -f server/Dockerfile -t tensora .
FROM node:22-alpine
WORKDIR /app
COPY server/package.json server/package-lock.json ./server/
RUN cd server && npm ci --omit=dev
COPY server/ ./server/
COPY web/ ./web/
ENV NODE_ENV=production PORT=8787 STATIC_DIR=/app/web
WORKDIR /app/server
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:${PORT:-8787}/healthz || exit 1
CMD ["node", "src/index.js"]
