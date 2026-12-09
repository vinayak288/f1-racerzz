FROM node:20-alpine
WORKDIR /app

COPY shared ./shared
COPY server/package*.json ./server/
WORKDIR /app/server
RUN npm ci

COPY server ./
RUN npm run build

EXPOSE 4000
CMD ["npm", "start"]
