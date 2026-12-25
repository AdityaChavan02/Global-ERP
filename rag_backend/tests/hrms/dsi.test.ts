import { describe, it, expect } from "vitest";
import { checkPost } from "../../src/services/dsi.service";

const img = "data:image/jpeg;base64,AAAA";
const ok = { title: "Tool rack", problem: "Tools on floor", improvement: "Rack fitted", beforeImages: [img, img], afterImages: [img] };

describe("DSI post check", () => {
    it("accepts a complete post", () => expect(checkPost(ok)).toBeNull());
    it("needs a title, both texts and both pictures", () => {
        expect(checkPost({ ...ok, title: " " })).toMatch(/title/);
        expect(checkPost({ ...ok, problem: "" })).toMatch(/wrong/);
        expect(checkPost({ ...ok, improvement: "" })).toMatch(/better/);
        expect(checkPost({ ...ok, beforeImages: [] })).toMatch(/picture/);
        expect(checkPost({ ...ok, beforeImages: [img, img, img] })).toMatch(/picture/);
        expect(checkPost({ ...ok, afterImages: ["http://x/y.jpg"] })).toMatch(/picture/);
    });
    it("refuses a huge picture", () => expect(checkPost({ ...ok, afterImages: ["data:image/png;base64," + "A".repeat(700_000)] })).toMatch(/too large/));
});
