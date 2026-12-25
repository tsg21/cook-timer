# Build stage: install everything and build the static app into dist/.
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Runtime stage: only production dependencies (just `yaml`), the built app,
# the small Node server and the plans. Cloud Run provides $PORT (default 8080).
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY server ./server
COPY --chown=node:node plans ./plans
EXPOSE 8080
USER node
CMD ["node", "server/prod.ts"]
