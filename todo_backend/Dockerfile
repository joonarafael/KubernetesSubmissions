# Build from the repository root:
#   docker build -f todo_backend/Dockerfile -t ghcr.io/joonarafael/todo-backend:4.8 .
#   k3d image import ghcr.io/joonarafael/todo-backend:4.8 -c k3s-default
FROM node:26-alpine AS build

WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY --parents */package.json ./
COPY todo_backend/tsconfig.json todo_backend/tsconfig.json
COPY todo_backend/src todo_backend/src

RUN npm ci && npm run build -w todo-backend

FROM node:26-alpine

WORKDIR /app

ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY --parents */package.json ./
RUN npm ci --omit=dev --ignore-scripts

COPY --from=build /app/todo_backend/dist ./dist

USER node

CMD ["node", "dist/index.js"]
