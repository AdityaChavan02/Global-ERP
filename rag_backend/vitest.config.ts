import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        environment: "node",
        // Scoped to the HRMS suite only. tests/pca.test.ts predates this
        // setup and is its own hand-rolled runner (calls process.exit
        // directly) invoked separately via ts-node, not a vitest spec.
        include: ["tests/hrms/**/*.test.ts", "tests/erp/**/*.test.ts"],
        testTimeout: 30000,
        hookTimeout: 30000,
        // HRMS integration tests share one Postgres instance and must not run
        // concurrently against it (they create/mutate overlapping Employee
        // rows keyed by EMPNO), so files run sequentially rather than the
        // default worker-pool parallelism.
        fileParallelism: false,
    },
});
