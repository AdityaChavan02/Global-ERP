# Use Node.js image
FROM node:20

# Attendance, late flags and scheduled jobs are all in Indian time; the base image defaults to UTC.
ENV TZ=Asia/Kolkata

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

# Run without administrator rights: only the folders the server writes to belong to it.
RUN mkdir -p uploads/storage static/captchas logs && chown -R node:node uploads static logs
USER node

# Start backend server properly in production.
# `npx prisma generate` is not in the CMD — it runs during the build phase;
# downloading the engine at runtime causes Render port-scan timeouts.
#
# `migrate deploy` is bounded by `timeout` and its failure does NOT block
# server start: a migration that hangs (e.g. lock contention with the
# still-serving old instance during a zero-downtime deploy) must not brick
# every future deploy. Pending migrations in this repo are also applied by
# hand (see prisma/migrations/*/RLS_apply.sql), so a skipped run is
# recoverable; a wedged deploy loop is not.
CMD ["sh", "-c", "timeout 210 npx prisma migrate deploy || echo '[startup] prisma migrate deploy did not finish cleanly; starting server anyway (apply pending migrations manually)'; exec node dist/server.js"]
