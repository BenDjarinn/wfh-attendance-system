FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/hr/package.json apps/hr/package.json
COPY apps/employee/package.json apps/employee/package.json
COPY packages/ packages/
RUN npm ci
COPY . .
RUN npm run build:employee

FROM nginx:stable-alpine AS runtime
COPY docker/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/employee/dist /usr/share/nginx/html
EXPOSE 80
