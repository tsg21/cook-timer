# Simple single-stage image: build the app, then serve it (and the plans API)
# with `vite preview`. Cloud Run provides $PORT (default 8080).
FROM node:24-slim
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

ENV PORT=8080
EXPOSE 8080
CMD ["sh", "-c", "npx vite preview --host 0.0.0.0 --port ${PORT} --strictPort"]
