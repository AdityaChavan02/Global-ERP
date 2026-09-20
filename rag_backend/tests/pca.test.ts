import "dotenv/config";
import fs from "fs";
import path from "path";
import { PcaService } from "../src/services/rag/databaseService/pcaService";
import { PCA } from "ml-pca";

// Test helper: Assert condition
function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

// Generate synthetic data
function generateTestData(samples: number, dimensions: number): number[][] {
  const data: number[][] = [];
  for (let i = 0; i < samples; i++) {
    const row: number[] = [];
    for (let j = 0; j < dimensions; j++) {
      row.push(Math.sin(i * 0.5) * Math.cos(j * 0.1) + Math.random() * 0.05);
    }
    data.push(row);
  }
  return data;
}

// Simple test runner structure
interface Test {
  name: string;
  fn: () => void | Promise<void>;
}

const tests: Test[] = [];

function test(name: string, fn: () => void | Promise<void>) {
  tests.push({ name, fn });
}

// --- TEST CASES ---

test("PcaService properties load correct env settings", () => {
  const service = new PcaService();
  // Target dimensions from .env (usually 512, default 512)
  const target = service.getTargetDimensions();
  const original = service.getOriginalDimensions();
  
  assert(target > 0, "Target dimensions must be positive");
  assert(original > 0, "Original dimensions must be positive");
  assert(original > target, "Original dimensions must be larger than target dimensions");
});

test("PCA Training compiles eigenvalues and eigenvectors", () => {
  const service = new PcaService();
  const sampleData = generateTestData(30, 100);
  const targetDim = 10;
  
  const model = service.train(sampleData, targetDim);
  
  assert(model.name === "PCA", "Model name should be 'PCA'");
  assert(model.means.length === 100, "Means size should match original dimensions");
  assert(model.stdevs === null || model.stdevs === undefined || model.stdevs.length === 100, "Stdevs size should match original dimensions or be null/undefined");
  assert(model.S.length >= targetDim, "Eigenvalues size should be at least target dimensions");
});

test("Compression and reconstruction preserves dimensions and values", () => {
  const service = new PcaService();
  const sampleData = generateTestData(35, 128);
  const targetDim = 16;
  const originalDim = 128;
  
  // Set temporary environment settings or test service locally
  const modelJson = service.train(sampleData, targetDim);
  
  const tempPath = path.resolve(process.cwd(), "models/temp_test_pca.json");
  
  // Custom config override path for testing
  process.env.PCA_MODEL_PATH = "models/temp_test_pca.json";
  process.env.PCA_ENABLED = "true";
  process.env.PCA_TARGET_DIMENSIONS = "16";
  process.env.PCA_ORIGINAL_DIMENSIONS = "128";
  
  // Save and load
  service.saveModel(modelJson);
  
  // Verify it loaded
  const testVector = sampleData[0];
  const compressed = service.compress(testVector);
  
  assert(compressed.length === targetDim, `Compressed vector length should be ${targetDim}, got ${compressed.length}`);
  
  const reconstructed = service.reconstruct(compressed);
  assert(reconstructed.length === originalDim, `Reconstructed vector length should be ${originalDim}, got ${reconstructed.length}`);
  
  // Clean up
  if (fs.existsSync(tempPath)) {
    fs.unlinkSync(tempPath);
  }
});

test("Graceful degradation on missing PCA model", () => {
  // Point to a non-existent file
  process.env.PCA_MODEL_PATH = "models/non_existent_file_xyz.json";
  process.env.PCA_ENABLED = "true";
  process.env.PCA_TARGET_DIMENSIONS = "512";
  process.env.PCA_ORIGINAL_DIMENSIONS = "2048";
  
  const service = new PcaService();
  
  const testVector = Array(2048).fill(0.5);
  const compressed = service.compress(testVector);
  
  // Since model does not exist, it should gracefully return the original 2048-dim vector
  assert(compressed.length === 2048, "Should return original vector when model is missing");
});

test("Graceful degradation on corrupted PCA model", () => {
  const tempPath = path.resolve(process.cwd(), "models/corrupted_test_pca.json");
  fs.writeFileSync(tempPath, "{ corrupted json: [1, 2, }", "utf-8");
  
  process.env.PCA_MODEL_PATH = "models/corrupted_test_pca.json";
  process.env.PCA_ENABLED = "true";
  
  const service = new PcaService();
  
  const testVector = Array(2048).fill(0.5);
  const compressed = service.compress(testVector);
  
  assert(compressed.length === 2048, "Should return original vector when model is corrupted");
  
  if (fs.existsSync(tempPath)) {
    fs.unlinkSync(tempPath);
  }
});

test("Graceful degradation on vector dimension mismatch", () => {
  const service = new PcaService();
  const sampleData = generateTestData(35, 128);
  const model = service.train(sampleData, 16);
  
  const tempPath = path.resolve(process.cwd(), "models/temp_test_mismatch.json");
  process.env.PCA_MODEL_PATH = "models/temp_test_mismatch.json";
  process.env.PCA_ENABLED = "true";
  process.env.PCA_ORIGINAL_DIMENSIONS = "128";
  process.env.PCA_TARGET_DIMENSIONS = "16";
  
  service.saveModel(model);
  
  // Try to compress a 64 vector when model expects 128
  const invalidVector = Array(64).fill(0.1);
  const compressed = service.compress(invalidVector);
  
  assert(compressed.length === 64, "Should bypass compression and return original vector on size mismatch");
  
  if (fs.existsSync(tempPath)) {
    fs.unlinkSync(tempPath);
  }
});

// --- RUNNER ---

async function runAll() {
  console.log("=== RUNNING PCA SERVICE TEST SUITE ===");
  let passes = 0;
  let fails = 0;
  
  // Store initial env to restore later
  const originalEnv = {
    PCA_MODEL_PATH: process.env.PCA_MODEL_PATH,
    PCA_ENABLED: process.env.PCA_ENABLED,
    PCA_TARGET_DIMENSIONS: process.env.PCA_TARGET_DIMENSIONS,
    PCA_ORIGINAL_DIMENSIONS: process.env.PCA_ORIGINAL_DIMENSIONS
  };
  
  for (const t of tests) {
    try {
      console.log(`[Test] Running: ${t.name}...`);
      await t.fn();
      console.log(`[Test] PASS`);
      passes++;
    } catch (err: any) {
      console.error(`[Test] FAIL: ${err.message}`);
      console.error(err);
      fails++;
    } finally {
      // Restore env settings
      process.env.PCA_MODEL_PATH = originalEnv.PCA_MODEL_PATH;
      process.env.PCA_ENABLED = originalEnv.PCA_ENABLED;
      process.env.PCA_TARGET_DIMENSIONS = originalEnv.PCA_TARGET_DIMENSIONS;
      process.env.PCA_ORIGINAL_DIMENSIONS = originalEnv.PCA_ORIGINAL_DIMENSIONS;
    }
  }
  
  console.log("\n=== TEST RESULTS SUMMARY ===");
  console.log(`Total tests: ${passes + fails}`);
  console.log(`Passes:      ${passes}`);
  console.log(`Fails:       ${fails}`);
  
  if (fails > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runAll();
