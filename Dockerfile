# Online mode: one Node process serving the app, the API and a SQLite database.
# Mount a persistent volume on /data, or the database is lost on every deploy.

FROM node:22-slim AS build
WORKDIR /app
COPY package.json yarn.lock ./
RUN corepack enable && yarn install --immutable
COPY . .
RUN VITE_BASE_URL= yarn vite build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080 \
    DATABASE_FILE=/data/secretsanta.db \
    STATIC_DIR=/app/dist
COPY --from=build /app/dist ./dist
COPY server/package.json server/app.ts server/index.ts ./server/
EXPOSE 8080
CMD ["node", "--disable-warning=ExperimentalWarning", "server/index.ts"]
