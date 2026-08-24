# Use Node.js image
FROM node:20

# Create app directory
WORKDIR /app

# Install Python and dependencies for PyMuPDF
RUN apt-get update && apt-get install -y python3 python3-pip python3-venv
RUN python3 -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"
RUN pip install pymupdf tabulate pdfplumber python-docx openpyxl xlrd pandas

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

# Compile TypeScript to JavaScript
RUN npx tsc

# Start backend server properly in production
# Removing `npx prisma generate` from CMD as it's already done during the build phase.
# Downloading the prisma engine at runtime takes too long and causes Render port scan timeouts.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/server.js"]
