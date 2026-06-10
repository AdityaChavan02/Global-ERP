const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'rag_backend', 'check-rag-status.ts');
let content = fs.readFileSync(filePath, 'utf8');

// Add cloudinary import
content = content.replace(
  "import dotenv from 'dotenv';",
  "import dotenv from 'dotenv';\nimport { v2 as cloudinary } from 'cloudinary';"
);

// Add cloudinary config
content = content.replace(
  "dotenv.config();",
  "dotenv.config();\n\ncloudinary.config({\n  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,\n  api_key: process.env.CLOUDINARY_API_KEY,\n  api_secret: process.env.CLOUDINARY_API_SECRET\n});"
);

// Replace Qdrant section
const oldQdrant = `  // 2. Check Qdrant Vector DB
  console.log('--- 🗄️ VECTOR DATABASE (Qdrant) ---');
  try {
    const response = await axios.get(\`\${QDRANT_URL}/collections/\${QDRANT_COLLECTION}\`);
    const data = response.data.result;
    console.log(\`Collection: \${QDRANT_COLLECTION}\`);
    console.log(\`Status: \${data.status}\`);
    console.log(\`Indexed Vectors: \${data.points_count}\`);
  } catch (error: any) {
    if (error.response && error.response.status === 404) {
      console.log(\`Collection '\${QDRANT_COLLECTION}' not found. Vectors: 0\`);
    } else {
      console.error('Failed to connect to Qdrant:', error.message);
    }
  }
  console.log();`;

const newQdrant = `  // 2. Check Qdrant Vector DB
  console.log('--- 🗄️ VECTOR DATABASE (Qdrant) ---');
  try {
    const response = await axios.get(\`\${QDRANT_URL}/collections/\${QDRANT_COLLECTION}\`);
    const data = response.data.result;
    console.log(\`Collection: \${QDRANT_COLLECTION}\`);
    console.log(\`Status: \${data.status}\`);
    console.log(\`Total Points: \${data.points_count}\`);
    console.log(\`Indexed Vectors: \${data.indexed_vectors_count || data.points_count}\`);
    if (data.segments_count) console.log(\`Segments: \${data.segments_count}\`);
    if (data.payload_schema) console.log(\`Payload Schema Keys: \${Object.keys(data.payload_schema).length}\`);
    
    // Attempt telemetry for overall disk usage
    try {
      const telRes = await axios.get(\`\${QDRANT_URL}/telemetry?anonymize=false\`);
      if (telRes.data?.result?.app?.system?.disk) {
        const disk = telRes.data.result.app.system.disk;
        console.log(\`\\nSystem Disk Total: \${formatSize(disk.total_bytes)}\`);
        console.log(\`System Disk Used: \${formatSize(disk.used_bytes)} (\${disk.used_percent}%)\`);
        console.log(\`System Disk Free: \${formatSize(disk.free_bytes)}\`);
      }
    } catch (e) {
      // Ignore telemetry errors
    }
  } catch (error: any) {
    if (error.response && error.response.status === 404) {
      console.log(\`Collection '\${QDRANT_COLLECTION}' not found. Vectors: 0\`);
    } else {
      console.error('Failed to connect to Qdrant:', error.message);
    }
  }
  console.log();

  // 2.5. Check Cloudinary
  console.log('--- ☁️ CLOUDINARY STORAGE ---');
  try {
    const usage = await cloudinary.api.usage();
    console.log(\`Plan: \${usage.plan}\`);
    if (usage.storage) {
       console.log(\`Storage Used: \${formatSize(usage.storage.usage)}\`);
    }
    if (usage.objects) {
       console.log(\`Total Assets: \${usage.objects.usage}\`);
    }
    if (usage.bandwidth) {
       console.log(\`Bandwidth Used: \${formatSize(usage.bandwidth.usage)}\`);
    }
    if (usage.credits) {
       console.log(\`Credits Used: \${usage.credits.usage} / \${usage.credits.limit || 'Unlimited'} (\${usage.credits.used_percent}%)\`);
    }
  } catch (error: any) {
    console.error('Failed to connect to Cloudinary:', error.message);
  }
  console.log();`;

content = content.replace(oldQdrant, newQdrant);
fs.writeFileSync(filePath, content);
console.log('patched');
