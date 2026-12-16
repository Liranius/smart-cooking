FROM node:24.22.2-bookworm-slim AS tools
WORKDIR /app
RUN npm install --global pnpm@12.4.2
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY packages/shared-types/package.json packages/shared-types/
COPY packages/recipe-schema/package.json packages/recipe-schema/

FROM tools AS runtime-deps
RUN pnpm --filter '@smart-cooking/api...' install --prod --frozen-lockfile

FROM tools AS build
COPY apps/web/package.json apps/web/
COPY packages/scheduler/package.json packages/scheduler/
COPY packages/sqlite-schema/package.json packages/sqlite-schema/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm exec turbo run build --filter=@smart-cooking/web --filter=@smart-cooking/api

FROM node:24.22.2-bookworm-slim AS api
WORKDIR /app
COPY --from=runtime-deps /app/ ./
COPY --from=build /app/packages/shared-types/dist/ packages/shared-types/dist/
COPY --from=build /app/packages/recipe-schema/dist/ packages/recipe-schema/dist/
COPY --from=build /app/apps/api/dist/ apps/api/dist/
USER node
CMD ["node", "apps/api/dist/main.js"]

FROM nginx:stable-alpine AS web
COPY infra/self-host/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist/ /usr/share/nginx/html/smart-cooking/
