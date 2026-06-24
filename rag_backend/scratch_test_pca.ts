import { PCA } from "ml-pca";
import { Matrix } from "ml-matrix";

function generateSyntheticEmbeddings(count: number, dimensions: number): number[][] {
  const data: number[][] = [];
  for (let i = 0; i < count; i++) {
    const row: number[] = [];
    for (let j = 0; j < dimensions; j++) {
      // Create some variance and correlation
      row.push(Math.sin(i * 0.1) * Math.cos(j * 0.2) + Math.random() * 0.1);
    }
    data.push(row);
  }
  return data;
}

function run() {
  console.log("Generating synthetic embeddings...");
  const originalDim = 2048;
  const targetDim = 512;
  const count = 600;
  const data = generateSyntheticEmbeddings(count, originalDim);

  console.log("Fitting PCA model...");
  const pca = new PCA(data);

  console.log("Explained variance first 5 components:", pca.getExplainedVariance().slice(0, 5));
  console.log("Cumulative variance first 5 components:", pca.getCumulativeVariance().slice(0, 5));

  // Find how many components are needed to preserve 99% variance
  const cumulativeVariance = pca.getCumulativeVariance();
  let k = targetDim;
  for (let i = 0; i < cumulativeVariance.length; i++) {
    if (cumulativeVariance[i] >= 0.99) {
      k = i + 1;
      break;
    }
  }
  console.log(`Components needed for 99% variance: ${k}`);

  console.log(`Compressing to ${targetDim} components...`);
  const compressed = pca.predict(data, { nComponents: targetDim });
  console.log(`Compressed dimensions: [${compressed.rows} x ${compressed.columns}]`);

  console.log("Inverting back to original dimensions...");
  const reconstructed = pca.invert(compressed);
  console.log(`Reconstructed dimensions: [${reconstructed.rows} x ${reconstructed.columns}]`);

  // Calculate reconstruction error (mean squared error or cosine similarity)
  let sumSquaredDiff = 0;
  let countCells = 0;
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < originalDim; c++) {
      const diff = data[r][c] - reconstructed.get(r, c);
      sumSquaredDiff += diff * diff;
      countCells++;
    }
  }
  const mse = sumSquaredDiff / countCells;
  console.log("Mean Squared Reconstruction Error:", mse);

  console.log("Saving model to JSON...");
  const json = pca.toJSON();
  console.log("Model JSON sample (means count):", json.means.length);

  console.log("Loading model from JSON...");
  const loadedPca = PCA.load(json);
  const compressedWithLoaded = loadedPca.predict(data, { nComponents: targetDim });
  
  // Verify that the prediction from the loaded model is identical
  let maxDiff = 0;
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < targetDim; c++) {
      const diff = Math.abs(compressed.get(r, c) - compressedWithLoaded.get(r, c));
      if (diff > maxDiff) maxDiff = diff;
    }
  }
  console.log("Max difference between original and loaded PCA prediction:", maxDiff);
}

run();
