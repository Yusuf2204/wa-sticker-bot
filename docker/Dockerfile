# =========================
# BASE IMAGE (NODE ALPINE)
# =========================
FROM node:20-alpine

# =========================
# SYSTEM DEPENDENCIES
# =========================
RUN apk add --no-cache \
  ffmpeg \
  chromium \
  yt-dlp \
  curl \
  ca-certificates \
  dumb-init

# =========================
# PUPPETEER ENV
# =========================
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
ENV NODE_ENV=production

# =========================
# WORKDIR
# =========================
WORKDIR /app

# =========================
# INSTALL DEPENDENCIES
# =========================
COPY package*.json ./
RUN npm install --omit=dev

# =========================
# COPY SOURCE
# =========================
COPY src ./src
COPY temp ./temp

# =========================
# RUNTIME
# =========================
ENTRYPOINT ["dumb-init", "--"]

CMD ["npm", "start"]
