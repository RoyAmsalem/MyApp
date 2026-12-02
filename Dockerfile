FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
ENV NODE_ENV=production
EXPOSE 3000
# free Render instance = 512MB: let V8 collect garbage before the container is killed
CMD ["node", "--max-old-space-size=380", "src/server.js"]
