FROM node:26-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN npm install -g pnpm@12
USER node
WORKDIR /usr/src/app

FROM base AS build
COPY --chown=node:node . /usr/src/app/

RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm --filter ./extractor deploy pruned

FROM base
COPY --from=build /usr/src/app/pruned .
CMD ["node", "--import", "./src/instrumentation.ts", "src/service/service.ts"]
