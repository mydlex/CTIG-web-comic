# Stage 1: Build static bundle natively on the CI host architecture (fast, avoids QEMU Node issues on arm/v7)
FROM --platform=$BUILDPLATFORM node:20-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html vite.config.js Comic1.pdf ./
COPY src ./src
COPY public ./public

RUN npm run build

# Stage 2: Lightweight static server supporting linux/arm/v7 (Raspberry Pi 2B), linux/arm64, and linux/amd64
FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/healthz || exit 1
