# Image is published in Artifact Registry. Build and push from the repository root:
#   docker build -f todo_backend/Dockerfile -t todo-backend:2.10 .
#   docker tag todo-backend:2.10 europe-north1-docker.pkg.dev/project-7dd55253-1ffb-44d9-8de/dwk/todo-backend:2.10
#   docker push europe-north1-docker.pkg.dev/project-7dd55253-1ffb-44d9-8de/dwk/todo-backend:2.10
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
