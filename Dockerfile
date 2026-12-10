FROM node:22-alpine

WORKDIR /app
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY worker/package.json worker/package.json
RUN pnpm install --frozen-lockfile --filter merry-office

COPY . .
RUN pnpm build

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4848 \
    CLAUDE_HOME=/claude \
    MERRY_CHECK_PIDS=0

EXPOSE 4848
CMD ["pnpm", "start"]
