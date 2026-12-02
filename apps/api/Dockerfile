FROM node:20-alpine AS build
WORKDIR /app

# Avoid root workspaces package.json so deps stay in apps/api/node_modules
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

WORKDIR /app/packages/shared
RUN npm install && npm run build

WORKDIR /app/apps/api
RUN npm install && npx nest build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/apps/api/dist ./dist
COPY --from=build /app/apps/api/package.json ./package.json
COPY --from=build /app/apps/api/node_modules ./node_modules
COPY --from=build /app/packages/shared /packages/shared
RUN mkdir -p node_modules/@snegpm \
  && rm -rf node_modules/@snegpm/shared \
  && ln -sf /packages/shared node_modules/@snegpm/shared
RUN mkdir -p /app/uploads
EXPOSE 4000
CMD ["node", "dist/main.js"]
