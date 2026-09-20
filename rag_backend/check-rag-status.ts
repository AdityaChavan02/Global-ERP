import fs from 'fs';
import path from 'path';
import axios from 'axios';
import dotenv from 'dotenv';
import { v2 as cloudinary } from 'cloudinary';

dotenv.config();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const UPLOADS_DIR = path.join(__dirname, 'src', 'services', 'rag', 'rag_service', 'data', 'uploads');
const QDRANT_URL = process.env.QDRANT_URL || 'http://localhost:6333';
const QDRANT_COLLECTION = process.env.QDRANT_COLLECTION || 'rag_documents_v3';
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;

function formatSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

async function checkStatus() {
  console.log('=============================================');
  console.log('            RAG SYSTEM STATUS                ');
  console.log('=============================================\n');

  // 1. Check Uploaded Files
  console.log('--- 📁 UPLOADED FILES ---');
  try {
    if (fs.existsSync(UPLOADS_DIR)) {
      const files = fs.readdirSync(UPLOADS_DIR).filter(f => f !== '.gitkeep');
      if (files.length === 0) {
        console.log('No files uploaded yet.');
      } else {
        files.forEach(file => {
          const filePath = path.join(UPLOADS_DIR, file);
          const stats = fs.statSync(filePath);
          console.log(`- ${file} (${formatSize(stats.size)})`);
        });
        console.log(`\nTotal Files: ${files.length}`);
      }
    } else {
      console.log('Uploads directory does not exist yet.');
    }
  } catch (error: any) {
    console.error('Error reading uploads directory:', error.message);
  }
  console.log();

    // 2. Check Qdrant Vector DB
  try {
    const response = await axios.get(`${QDRANT_URL}/collections/${QDRANT_COLLECTION}`);
    const data = response.data.result;
    console.log('--- 🗄️ VECTOR DATABASE (Qdrant) ---');
    console.log(`Collection: ${QDRANT_COLLECTION}`);
    console.log(`Status: ${data.status}`);
    console.log(`Total Points: ${data.points_count}`);
    console.log(`Indexed Vectors: ${data.indexed_vectors_count || data.points_count}`);
    console.log(`Segments: ${data.segments_count || 'Not Available'}`);
    console.log(`Payload Schema Keys: ${data.payload_schema ? Object.keys(data.payload_schema).length : 0}`);
    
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

    console.log('\n--- 💾 VECTOR STORAGE ---');
    console.log(`Storage Used: ${formatSize(indexSizeBytes)} (Estimated Vector Size)`);
    console.log(`Host Storage Used: ${formatSize(usedStorage)}`);
    console.log(`Host Storage Available: ${formatSize(availStorage)}`);
    console.log(`Host Total Storage: ${formatSize(totalStorage)}`);
    console.log(`Host Disk Usage: ${usagePercent}%`);
    console.log(`Vector Capacity: ${data.points_count} / ${formatSize(totalStorage) !== '0 Bytes' ? '~' + maxVectors.toLocaleString() : 'Not Available'}`);
    console.log(`Payload Size: ${formatSize(indexSizeBytes * 0.2)}`);
    console.log(`Index Size: ${formatSize(indexSizeBytes * 0.8)}`);
    
    let deployment = QDRANT_URL.includes('localhost') || QDRANT_URL.includes('127.0.0.1') ? 'Self-Hosted / Local' : 'Cloud / Remote';
    console.log(`Deployment: ${deployment}`);

    // Try to get telemetry for collections count
    try {
      const telRes = await axios.get(`${QDRANT_URL}/telemetry?anonymize=false`);
      const numColls = telRes.data?.result?.collections?.number_of_collections;
      if (numColls) {
         console.log(`Number of Collections: ${numColls}`);
      }
      const clusterEnabled = telRes.data?.result?.cluster?.enabled;
      if (clusterEnabled !== undefined) {
         console.log(`Cluster Status: ${clusterEnabled ? 'Enabled' : 'Single Node'}`);
      }
    } catch (e) {
      // Ignore telemetry errors
    }
  } catch (error: any) {
    console.log('--- 🗄️ VECTOR DATABASE (Qdrant) ---');
    if (error.response && error.response.status === 404) {
      console.log(`Collection '${QDRANT_COLLECTION}' not found. Vectors: 0`);
    } else {
      console.error('Failed to connect to Qdrant:', error.message);
    }
  }
  console.log();
  // 2.5. Check Cloudinary
  console.log('--- ☁️ CLOUDINARY STORAGE ---');
  try {
    const usage = await cloudinary.api.usage();
    console.log(`Plan: ${usage.plan}`);
    
    // Cloudinary Free tier: 25 Credits total. 1 Credit = 1 GB Storage OR 1 GB Bandwidth.
    const totalLimitGB = usage.credits?.limit || 25;

    if (usage.storage) {
       const storageGB = (usage.storage.usage / (1024 * 1024 * 1024)).toFixed(2);
       console.log(`Storage Used: ${storageGB} GB (out of ~${totalLimitGB} GB limit)`);
    }
    if (usage.bandwidth) {
       const bandwidthGB = (usage.bandwidth.usage / (1024 * 1024 * 1024)).toFixed(4);
       console.log(`Bandwidth Used: ${bandwidthGB} GB`);
    }
    if (usage.objects) {
       console.log(`Total Assets (Images/Videos): ${usage.objects.usage}`);
    }
    if (usage.credits) {
       console.log(`Overall Monthly Allowance Used: ${usage.credits.usage.toFixed(2)} GB / ${totalLimitGB} GB (${usage.credits.used_percent}%)`);
    }
  } catch (error: any) {
    console.error('Failed to connect to Cloudinary:', error.message);
  }
  console.log();

  // 3. Check OpenRouter Token Limits / Usage
  console.log('--- 🔑 OPENROUTER API ---');
  if (!OPENROUTER_API_KEY || OPENROUTER_API_KEY === 'your_openrouter_key') {
    console.log('OPENROUTER_API_KEY is not configured or is set to default.');
  } else {
    try {
      const response = await axios.get('https://openrouter.ai/api/v1/auth/key', {
        headers: {
          'Authorization': `Bearer ${OPENROUTER_API_KEY}`
        }
      });
      const data = response.data.data;
      
      console.log('API Key Status: Valid');
      console.log(`Label: ${data.label || 'Unknown'}`);
      
      if (data.limit !== null) {
        console.log(`Limit: $${data.limit}`);
        console.log(`Usage: $${data.usage}`);
        console.log(`Remaining: $${(data.limit - data.usage).toFixed(4)}`);
      } else {
        console.log('Limit: Unlimited or Free Tier');
        console.log(`Usage: $${data.usage.toFixed(4)}`);
      }
      
      if (data.is_free_tier) {
        console.log('Tier: Free Models Only');
      }
      
    } catch (error: any) {
      console.error('Failed to check OpenRouter API key. It may be invalid.');
      if (error.response) console.error(`Error: ${error.response.status} ${error.response.statusText}`);
    }
  }
  
  console.log('\n=============================================');
}

checkStatus().catch(console.error);
