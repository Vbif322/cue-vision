# Фронт тренировок для локального запуска: сборка и nginx с прокси /api в сервис app.
# На сервере фронт отдаёт системный nginx (deploy/), этот образ там не нужен.
FROM node:24-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
COPY apps/training/package.json apps/training/
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.28-alpine
COPY nginx.local.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/apps/training/dist /usr/share/nginx/html
EXPOSE 80
