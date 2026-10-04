// Tenant data may reach an outside AI provider only with the organization's explicit opt-in (plan §2.5).
export function assertExternalAiAllowed(purpose: string): void {
    if (process.env.ALLOW_EXTERNAL_AI !== "true") {
        throw new Error(
            `External AI is disabled (${purpose}). Set ALLOW_EXTERNAL_AI=true only after the organization opts in to sending data to an outside AI provider.`
        );
    }
}

// Passed as `fetch` to every OpenAI-SDK client that points at an outside provider.
export const externalAiFetch: typeof fetch = (input, init) => {
    assertExternalAiAllowed("OpenAI-compatible client");
    return fetch(input, init);
};
