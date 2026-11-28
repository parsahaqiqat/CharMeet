FROM node:24-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS dependencies
WORKDIR /srv/charmeet
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 NODE_USE_ENV_PROXY=1
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM dependencies AS build
COPY tsconfig.json ./
COPY apps apps
COPY packages packages
RUN pnpm design:validate && pnpm build

FROM dependencies AS production-dependencies
RUN pnpm install --prod --frozen-lockfile

FROM node:24-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS api
WORKDIR /srv/charmeet
ENV NODE_ENV=production
COPY package.json LICENSE NOTICE ./
COPY --from=production-dependencies /srv/charmeet/node_modules ./node_modules
COPY --from=build /srv/charmeet/dist/api ./dist/api
COPY packages/db ./packages/db
COPY --chmod=0755 infra/charmeet /usr/local/bin/charmeet
USER node
CMD ["node", "dist/api/main.js"]

FROM caddy:2.10-alpine@sha256:4c6e91c6ed0e2fa03efd5b44747b625fec79bc9cd06ac5235a779726618e530d AS gateway
COPY --from=build /srv/charmeet/dist/portal /srv
COPY LICENSE NOTICE /srv/licenses/
COPY infra/Caddyfile /etc/caddy/Caddyfile
