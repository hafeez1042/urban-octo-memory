FROM node:22-alpine AS source
RUN corepack enable && corepack prepare pnpm@9.0.0 --activate
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile

FROM source AS api-build
RUN pnpm turbo run build --filter=@services/core && pnpm --filter @services/core deploy --prod /out

FROM node:22-alpine AS api
ENV NODE_ENV=production
WORKDIR /app
COPY --from=api-build /out ./
# Mount a volume here to keep the files. The output of the container has the same lines.
ENV LOG_DIR=/logs
RUN mkdir /logs && chown node /logs
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]

# Runs once per release, before the new API starts.
FROM api AS migrate
CMD ["node_modules/.bin/sequelize-cli", "db:migrate"]

FROM source AS web-build
ARG VITE_AUTH_MODE=entra
ARG VITE_ENTRA_TENANT_ID
ARG VITE_ENTRA_CLIENT_ID
ARG VITE_ENTRA_SCOPE
# Without them the image would build, and nobody could sign in.
RUN [ "$VITE_AUTH_MODE" = dev ] || : "${VITE_ENTRA_TENANT_ID:?}" "${VITE_ENTRA_CLIENT_ID:?}" "${VITE_ENTRA_SCOPE:?}"
RUN pnpm turbo run build --filter=@frontend/web

FROM nginxinc/nginx-unprivileged:1.28-alpine AS web
ENV API_URL=http://api:3000 ACCESS_LOG=/dev/stdout
COPY docker/nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=web-build /app/frontend/web/dist /usr/share/nginx/html
EXPOSE 8080
