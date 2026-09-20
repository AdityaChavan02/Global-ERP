import fs from "fs";
import path from "path";
import { PCA, PCAModel } from "ml-pca";
import { Matrix } from "ml-matrix";

export class PcaService {
  private model: PCA | null = null;
  private isLoaded = false;

  constructor() {
    if (this.isEnabled()) {
      this.tryLoadModel();
    }
  }

  /**
   * Check if PCA is enabled in the configuration
   */
  public isEnabled(): boolean {
    return process.env.PCA_ENABLED === "true";
  }

  /**
   * Get configured target dimensions
   */
  public getTargetDimensions(): number {
    return parseInt(process.env.PCA_TARGET_DIMENSIONS || "512", 10);
  }

  /**
   * Get configured original dimensions
   */
  public getOriginalDimensions(): number {
    return parseInt(process.env.PCA_ORIGINAL_DIMENSIONS || "2048", 10);
  }

  /**
   * Get the configured path to the PCA model
   */
  public getModelPath(): string {
    return process.env.PCA_MODEL_PATH || "models/pca_model.json";
  }

  /**
   * Try loading the PCA model from persistent storage
   */
  public tryLoadModel(): boolean {
    try {
      const modelPath = this.getModelPath();
      const candidatePaths = [
        path.resolve(process.cwd(), modelPath),
        path.resolve(process.cwd(), "rag_backend", modelPath),
        path.resolve(__dirname, "../../../../", modelPath),
      ];

      let absolutePath = "";
      for (const p of candidatePaths) {
        if (fs.existsSync(p)) {
          absolutePath = p;
          break;
        }
      }

      if (!absolutePath) {
        console.warn(`[PcaService] PCA model file not found in candidates: ${candidatePaths.join(", ")}. PCA compression will be bypassed until trained.`);
        this.model = null;
        this.isLoaded = false;
        return false;
      }

      const modelJsonStr = fs.readFileSync(absolutePath, "utf-8");
      const modelData = JSON.parse(modelJsonStr);
      
      // Load model into ml-pca
      this.model = PCA.load(modelData);
      this.isLoaded = true;
      console.log(`[PcaService] Successfully loaded PCA model from ${absolutePath}. Target dimensions: ${this.getTargetDimensions()}`);
      return true;
    } catch (error: any) {
      console.error(`[PcaService] Failed to load PCA model: ${error.message}. Bypassing PCA compression.`);
      this.model = null;
      this.isLoaded = false;
      return false;
    }
  }

  /**
   * Compress a single embedding vector using the loaded PCA model
   */
  public compress(vector: number[]): number[] {
    if (!this.isEnabled()) {
      return vector;
    }

    if (!this.isLoaded || !this.model) {
      // Lazy load attempt in case it wasn't ready during construction
      const loaded = this.tryLoadModel();
      if (!loaded) {
        return vector;
      }
    }

    try {
      const originalDim = this.getOriginalDimensions();
      const targetDim = this.getTargetDimensions();

      if (vector.length !== originalDim) {
        console.warn(`[PcaService] Embedding dimension mismatch. Expected ${originalDim}, got ${vector.length}. Bypassing compression.`);
        return vector;
      }

      // ml-pca predict expects a 2D array/Matrix [samples][features]
      const matrix = this.model!.predict([vector], { nComponents: targetDim });
      return matrix.getRow(0);
    } catch (error: any) {
      console.error(`[PcaService] Error during compression: ${error.message}. Returning original vector.`);
      return vector;
    }
  }

  /**
   * Compress a batch of embedding vectors using the loaded PCA model
   */
  public compressBatch(vectors: number[][]): number[][] {
    if (!this.isEnabled() || vectors.length === 0) {
      return vectors;
    }

    if (!this.isLoaded || !this.model) {
      const loaded = this.tryLoadModel();
      if (!loaded) {
        return vectors;
      }
    }

    try {
      const originalDim = this.getOriginalDimensions();
      const targetDim = this.getTargetDimensions();

      // Validate all dimensions
      for (const vector of vectors) {
        if (vector.length !== originalDim) {
          console.warn(`[PcaService] Batch contains vector with invalid dimensions. Expected ${originalDim}, got ${vector.length}. Bypassing compression for this batch.`);
          return vectors;
        }
      }

      const matrix = this.model!.predict(vectors, { nComponents: targetDim });
      return matrix.to2DArray();
    } catch (error: any) {
      console.error(`[PcaService] Error during batch compression: ${error.message}. Returning original vectors.`);
      return vectors;
    }
  }

  /**
   * Reconstruct a compressed embedding vector back to the original dimensions using PCA inverse transform
   */
  public reconstruct(vector: number[]): number[] {
    if (!this.isEnabled()) {
      return vector;
    }

    if (!this.isLoaded || !this.model) {
      const loaded = this.tryLoadModel();
      if (!loaded) {
        return vector;
      }
    }

    try {
      const targetDim = this.getTargetDimensions();

      if (vector.length !== targetDim) {
        console.warn(`[PcaService] Reconstructed vector dimension mismatch. Expected ${targetDim}, got ${vector.length}.`);
        return vector;
      }

      const matrix = new Matrix([vector]);
      const reconstructedMatrix = this.model!.invert(matrix);
      return reconstructedMatrix.getRow(0);
    } catch (error: any) {
      console.error(`[PcaService] Error during reconstruction: ${error.message}. Returning original vector.`);
      return vector;
    }
  }

  /**
   * Reconstruct a batch of compressed embedding vectors back to original dimensions
   */
  public reconstructBatch(vectors: number[][]): number[][] {
    if (!this.isEnabled() || vectors.length === 0) {
      return vectors;
    }

    if (!this.isLoaded || !this.model) {
      const loaded = this.tryLoadModel();
      if (!loaded) {
        return vectors;
      }
    }

    try {
      const matrix = new Matrix(vectors);
      const reconstructedMatrix = this.model!.invert(matrix);
      return reconstructedMatrix.to2DArray();
    } catch (error: any) {
      console.error(`[PcaService] Error during batch reconstruction: ${error.message}. Returning original vectors.`);
      return vectors;
    }
  }

  /**
   * Train a new PCA model using a representative dataset of embeddings
   */
  public train(embeddings: number[][], targetDimensions: number): PCAModel {
    if (embeddings.length === 0) {
      throw new Error("[PcaService] Training dataset cannot be empty.");
    }

    const originalDim = embeddings[0].length;
    console.log(`[PcaService] Training PCA model with ${embeddings.length} samples. Original dimensions: ${originalDim}, Target dimensions: ${targetDimensions}`);

    if (embeddings.length <= targetDimensions) {
      throw new Error(`[PcaService] Number of training samples (${embeddings.length}) must be strictly greater than target dimensions (${targetDimensions}) for SVD computation.`);
    }

    // Train the model
    const pca = new PCA(embeddings, {
      method: "SVD",
      center: true,
      scale: false // Keep original scaling of embeddings to preserve cosine distance similarity
    });

    const cumulativeVariance = pca.getCumulativeVariance();
    const variancePreserved = cumulativeVariance[targetDimensions - 1] || 0;
    console.log(`[PcaService] Training completed. Cumulative variance preserved at ${targetDimensions} components: ${(variancePreserved * 100).toFixed(4)}%`);

    const modelJson = pca.toJSON();
    return modelJson;
  }

  /**
   * Save a trained PCA model to disk
   */
  public saveModel(model: PCAModel): void {
    try {
      const modelPath = this.getModelPath();
      const absolutePath = path.resolve(process.cwd(), modelPath);
      const directory = path.dirname(absolutePath);

      if (!fs.existsSync(directory)) {
        fs.mkdirSync(directory, { recursive: true });
      }

      fs.writeFileSync(absolutePath, JSON.stringify(model, null, 2), "utf-8");
      console.log(`[PcaService] PCA model saved successfully to: ${absolutePath}`);
      
      // Reload the model into current service memory
      this.tryLoadModel();
    } catch (error: any) {
      throw new Error(`[PcaService] Failed to save PCA model: ${error.message}`);
    }
  }
}

export const pcaService = new PcaService();
