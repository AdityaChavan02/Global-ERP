const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'rag_backend', 'check-rag-status.ts');
let content = fs.readFileSync(filePath, 'utf8');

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
    
    // Estimate Storage
    let totalStorage = 0;
    let availStorage = 0;
    let usedStorage = 0;
    let usagePercent = '0.00';
    try {
      // Use host disk stats as local DB limits
      const stat = fs.statfsSync(process.cwd());
      totalStorage = stat.blocks * stat.bsize;
      availStorage = stat.bavail * stat.bsize;
      usedStorage = totalStorage - availStorage;
      usagePercent = ((usedStorage / totalStorage) * 100).toFixed(2);
    } catch(e) {}

    // Estimate vector payload size (2048 dimensions * 4 bytes + ~2KB payload overhead = ~10KB per vector)
    const bytesPerVector = 10240;
    const indexSizeBytes = data.points_count * bytesPerVector;
    const maxVectors = Math.floor(totalStorage / bytesPerVector);

    console.log('\\n--- 💾 VECTOR STORAGE ---');
    console.log(\`Storage Used: \${formatSize(indexSizeBytes)} (Estimated Vector Size)\`);
    console.log(\`Host Storage Used: \${formatSize(usedStorage)}\`);
    console.log(\`Host Storage Available: \${formatSize(availStorage)}\`);
    console.log(\`Host Total Storage: \${formatSize(totalStorage)}\`);
    console.log(\`Host Disk Usage: \${usagePercent}%\`);
    console.log(\`Vector Capacity: \${data.points_count} / \${formatSize(totalStorage) !== '0 Bytes' ? '~' + maxVectors.toLocaleString() : 'Not Available'}\`);
    console.log(\`Payload Size: \${formatSize(indexSizeBytes * 0.2)}\`);
    console.log(\`Index Size: \${formatSize(indexSizeBytes * 0.8)}\`);
    
    let deployment = QDRANT_URL.includes('localhost') || QDRANT_URL.includes('127.0.0.1') ? 'Self-Hosted / Local' : 'Cloud / Remote';
    console.log(\`Deployment: \${deployment}\`);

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

// Need to match the entire block starting from "// 2. Check Qdrant Vector DB" up to "// 2.5. Check Cloudinary"
const regex = /\/\/ 2\. Check Qdrant Vector DB[\s\S]*?(?=\/\/ 2\.5\. Check Cloudinary)/;
content = content.replace(regex, newQdrant + '\n  ');
fs.writeFileSync(filePath, content);
console.log('patched');
