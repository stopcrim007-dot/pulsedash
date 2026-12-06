# --- build stage ---------------------------------------------------------
FROM node:22-alpine AS build
WORKDIR /app

# dependencies first for layer caching
COPY package.json package-lock.json ./
RUN npm ci

# sources + static build
COPY . .
RUN npm run build

# --- runtime stage ---------------------------------------------------------
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]