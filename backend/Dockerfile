FROM node:24-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 make g++ bash ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev

COPY src ./src

RUN chown -R node:node /app
USER node

EXPOSE 5000
CMD ["npm", "start"]
