FROM node:24-bookworm-slim AS backend
WORKDIR /app
COPY backend/package*.json ./
RUN npm ci
COPY backend/tsconfig*.json ./
COPY backend/src ./src
RUN npm run build
COPY backend/migrations ./migrations
USER node
EXPOSE 3000
CMD ["sh", "-ec", "npm run db:migrate && export JWT_SECRET=${JWT_SECRET:-$(node -p 'require(\"node:crypto\").randomBytes(32).toString(\"hex\")')} && exec node dist/server.js"]

FROM node:24-bookworm-slim AS frontend-build
WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM nginx:alpine AS frontend
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=frontend-build /app/dist /usr/share/nginx/html
EXPOSE 80
