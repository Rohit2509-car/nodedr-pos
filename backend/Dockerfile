FROM node:22-bookworm-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates python3 make g++ && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci

COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npx --no-install prisma generate

COPY src ./src

RUN mkdir -p /app/data

ENV NODE_ENV=production
ENV PORT=4000
ENV DATABASE_URL=file:/app/data/pos.db

EXPOSE 4000

CMD ["sh", "-c", "npx --no-install prisma db push && node src/server.js"]
