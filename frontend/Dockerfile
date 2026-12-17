# React frontend. Build from frontend/: docker build -t healthcare-web .

# Build stage: compile the app into static files in /app/dist.
FROM node:24-alpine AS build

WORKDIR /app

# Dependencies first, so editing src/ doesn't reinstall packages.
# npm ci installs exactly what package-lock.json lists, and fails if it's out of date.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# Serve stage: nginx serves the static files and proxies /api to FastAPI.
FROM nginx:stable-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
