const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'rag_backend', 'check-rag-status.ts');
let content = fs.readFileSync(filePath, 'utf8');

const oldQdrant = `  // 2. Check Qdrant Vector DB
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
  console.log();`;

const newQdrant = `  // 2. Check Qdrant Vector DB
  try {
    const response = await axios.get(\`\${QDRANT_URL}/collections/\${QDRANT_COLLECTION}\`);
    const data = response.data.result;
    console.log('--- 🗄️ VECTOR DATABASE (Qdrant) ---');
    console.log(\`Collection: \${QDRANT_COLLECTION}\`);
    console.log(\`Status: \${data.status}\`);
    console.log(\`Total Points: \${data.points_count}\`);
    console.log(\`Indexed Vectors: \${data.indexed_vectors_count || data.points_count}\`);
    console.log(\`Segments: \${data.segments_count || 'Not Available'}\`);
    console.log(\`Payload Schema Keys: \${data.payload_schema ? Object.keys(data.payload_schema).length : 0}\`);
    
    console.log('\\n--- 💾 VECTOR STORAGE ---');
    console.log(\`Storage Used: Not Available\`);
    console.log(\`Storage Available: Not Available\`);
    console.log(\`Total Storage: Not Available\`);
    console.log(\`Usage: Not Available\`);
    console.log(\`Vector Capacity: \${data.points_count} / Not Available\`);
    console.log(\`Payload Size: Not Available\`);
    console.log(\`Index Size: Not Available\`);
    console.log(\`Disk Usage: Not Available\`);
    console.log(\`RAM Usage: Not Available\`);
    
    let deployment = QDRANT_URL.includes('localhost') || QDRANT_URL.includes('127.0.0.1') ? 'Self-Hosted / Local' : 'Cloud / Remote';
    console.log(\`Deployment: \${deployment}\`);
    console.log(\`Plan: Not Available\`);

    // Try to get telemetry for collections count
    try {
      const telRes = await axios.get(\`\${QDRANT_URL}/telemetry?anonymize=false\`);
      const numColls = telRes.data?.result?.collections?.number_of_collections;
      if (numColls) {
         console.log(\`Number of Collections: \${numColls}\`);
      }
      const clusterEnabled = telRes.data?.result?.cluster?.enabled;
      if (clusterEnabled !== undefined) {
         console.log(\`Cluster Status: \${clusterEnabled ? 'Enabled' : 'Single Node'}\`);
      }
    } catch (e) {
      // Ignore telemetry errors
    }
  } catch (error: any) {
    console.log('--- 🗄️ VECTOR DATABASE (Qdrant) ---');
    if (error.response && error.response.status === 404) {
      console.log(\`Collection '\${QDRANT_COLLECTION}' not found. Vectors: 0\`);
    } else {
      console.error('Failed to connect to Qdrant:', error.message);
    }
  }
  console.log();`;

content = content.replace(oldQdrant, newQdrant);
fs.writeFileSync(filePath, content);
console.log('patched');
