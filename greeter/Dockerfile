# Build from the repository root:
#   docker build -f greeter/Dockerfile -t greeter:5.3 .
#   k3d image import greeter:5.3 -c k3s-default
FROM node:26-alpine AS build

WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY --parents */package.json ./
COPY greeter/tsconfig.json greeter/tsconfig.json
COPY greeter/src greeter/src

RUN npm ci && npm run build -w greeter

FROM node:26-alpine

WORKDIR /app

ENV NODE_ENV=production

COPY --from=build /app/greeter/dist ./dist

USER node

CMD ["node", "dist/index.js"]
