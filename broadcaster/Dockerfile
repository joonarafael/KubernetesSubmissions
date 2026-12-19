# Build from the repository root:
#   docker build -f broadcaster/Dockerfile -t ghcr.io/joonarafael/todo-broadcaster:4.8 .
#   k3d image import ghcr.io/joonarafael/todo-broadcaster:4.8 -c k3s-default
FROM node:26-alpine AS build

WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY --parents */package.json ./
COPY broadcaster/tsconfig.json broadcaster/tsconfig.json
COPY broadcaster/src broadcaster/src

RUN npm ci && npm run build -w todo-broadcaster

FROM node:26-alpine

WORKDIR /app

ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY --parents */package.json ./
RUN npm ci --omit=dev --ignore-scripts

COPY --from=build /app/broadcaster/dist ./dist

USER node

CMD ["node", "dist/index.js"]
