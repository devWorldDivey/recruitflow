FROM node:20-alpine

WORKDIR /app

# Install dependencies first (cached layer)
COPY package.json ./
RUN npm install --production

# Copy source code
COPY . .

# Create uploads folder
RUN mkdir -p uploads

EXPOSE 3000

CMD ["node", "server.js"]
