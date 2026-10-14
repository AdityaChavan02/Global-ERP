import { describe, it, expect } from "vitest";
import { makeCommKey } from "../../src/services/zktecoPoller.service";

// Unit test for the ZKTeco comm-key token (no database needed). The vector is
// worked out by hand from pyzk's make_commkey: key 0, session 0x1234.
//   k = 0x1234 -> bytes 34 12 00 00
//   XOR 'Z' 'K' 'S' 'O' -> 6e 59 53 4f
//   unpack/pack HH swap  -> 53 4f 6e 59
//   XOR ticks 0x32 on bytes 0,1,3 and set byte 2 to 0x32 -> 61 7d 32 6b
// The live device check (2026-10-14) also accepted key 0 with the serial read
// back, which is the real end-to-end proof.
describe("makeCommKey (pyzk make_commkey)", () => {
    it("matches the hand-computed vector for key 0, session 0x1234", () => {
        expect(makeCommKey(0, 0x1234)).toEqual(Buffer.from([0x61, 0x7d, 0x32, 0x6b]));
    });

    it("returns four bytes and changes with the session id", () => {
        // pyzk writes byte 2 as the constant `ticks`, so the session's low
        // byte never reaches the token. Vary a higher byte instead.
        const a = makeCommKey(0, 0x1234);
        const b = makeCommKey(0, 0x1334);
        expect(a.length).toBe(4);
        expect(a.equals(b)).toBe(false);
    });

    it("changes with the device comm key", () => {
        expect(makeCommKey(0, 0x1234).equals(makeCommKey(12345, 0x1234))).toBe(false);
    });
});
