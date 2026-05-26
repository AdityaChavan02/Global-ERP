# Use Node.js image
FROM node:20

# Create app directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies (include devDependencies so Prisma CLI is available during build)
RUN npm install --include=dev

# Copy prisma schema
COPY prisma ./prisma/

# Generate Prisma client
RUN npx prisma generate

# Copy all project files
COPY . .

# Expose backend port
EXPOSE 5000

# Start backend server
CMD ["sh", "-c", "npx prisma generate && npx prisma migrate deploy && npm run dev"]
