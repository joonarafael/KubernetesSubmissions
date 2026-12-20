# Build from the repository root:
#   docker build -f dummy_site/Dockerfile -t ghcr.io/joonarafael/dummy-site-controller:5.1 .
#   k3d image import ghcr.io/joonarafael/dummy-site-controller:5.1 -c k3s-default
FROM node:26-alpine AS build

WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY --parents */package.json ./
COPY dummy_site/tsconfig.json dummy_site/tsconfig.json
COPY dummy_site/src dummy_site/src

RUN npm ci && npm run build -w dummy-site

FROM node:26-alpine

WORKDIR /app

ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY --parents */package.json ./
RUN npm ci --omit=dev --ignore-scripts

COPY --from=build /app/dummy_site/dist ./dist

USER node

CMD ["node", "dist/index.js"]
