# Built in two steps so the published image holds only what the server runs: stored images are paid for by size.
FROM node:20-slim AS build
# Prisma needs OpenSSL, which the slim base leaves out.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies (include devDependencies so Prisma CLI is available during build)
# "ci" installs exactly what the lock file records, and fails if it and package.json disagree.
RUN npm ci --include=dev

# Copy prisma schema
COPY prisma ./prisma/

# Generate Prisma client
RUN npx prisma generate

# Copy all project files
COPY . .

# Expose backend port
EXPOSE 5000

# Compile TypeScript to JavaScript
RUN npx tsc

# Drop the build tools. The generated database client stays.
RUN npm prune --omit=dev && test -d node_modules/.prisma/client

FROM node:20-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

# Attendance, late flags and scheduled jobs are all in Indian time; the base image defaults to UTC.
ENV TZ=Asia/Kolkata

# Create app directory
WORKDIR /app

# Python is only for the document-reading modules, which the HR product does not run. Left out by default, so there is
# less in the image to attack: build with --build-arg WITH_PYTHON=true if they are ever switched on.
ARG WITH_PYTHON=false
RUN if [ "$WITH_PYTHON" = "true" ]; then apt-get update && apt-get install -y python3 python3-pip python3-venv && python3 -m venv /opt/venv && /opt/venv/bin/pip install pymupdf tabulate pdfplumber python-docx openpyxl xlrd pandas; fi
ENV PATH="/opt/venv/bin:$PATH"

COPY --from=build /app ./
EXPOSE 5000

# Run without administrator rights: only the folders the server writes to belong to it.
RUN mkdir -p uploads/storage static/captchas logs && chown -R node:node uploads static logs
USER node

# Database changes are applied by hand (deploy/cloud and docs): never at start, where a failure would stop the server.
CMD ["node", "dist/server.js"]
