# Image is published in Artifact Registry. Build and push from the repository root:
#   docker build -f broadcaster/Dockerfile -t todo-broadcaster:1.0 .
#   docker tag todo-broadcaster:1.0 europe-north1-docker.pkg.dev/project-7dd55253-1ffb-44d9-8de/dwk/todo-broadcaster:1.0
#   docker push europe-north1-docker.pkg.dev/project-7dd55253-1ffb-44d9-8de/dwk/todo-broadcaster:1.0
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
