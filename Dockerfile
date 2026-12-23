FROM node:24-slim

WORKDIR /app

# Copy manifests first for better layer caching
COPY package.json ./
COPY server/package.json server/package-lock.json ./server/
COPY client/package.json client/package-lock.json ./client/

# Install server and client dependencies (including devDependencies for TS/Vite build)
RUN npm --prefix server ci --include=dev && npm --prefix client ci --include=dev

# Copy full source
COPY server ./server
COPY client ./client

# Build frontend (client/dist) and backend (server/dist)
RUN npm --prefix client run build && npm --prefix server run build

# Ensure SQLite data directory exists
RUN mkdir -p /app/server/data

ENV NODE_ENV=production
ENV PORT=4000
ENV DATABASE_PATH=/app/server/data/skillloop.sqlite

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/dist/index.js"]
