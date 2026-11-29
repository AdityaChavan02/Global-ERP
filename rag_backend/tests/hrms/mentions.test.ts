import { describe, expect, it } from "vitest";
import { findMentions } from "../../src/utils/mentions";

/** In chat a person is mentioned just by writing their name. */
const people = [
    { empno: "A", name: "Rajesh Chavan" },
    { empno: "B", name: "Dipali Dongare" },
    { empno: "C", name: "Abhijeet Chinchankar" },
    { empno: "D", name: "Abhijeet Umarani" },
    { empno: "E", name: "Gayatri Chatar (Trainee)" },
];
const who = (s: string) => findMentions(s, people).map((m) => m.empno);

describe("findMentions", () => {
    it("finds a full name or a first name that only one person has, in any capitals", () => {
        expect(who("rajesh chavan please see this")).toEqual(["A"]);
        expect(who("Ask Dipali, then Gayatri.")).toEqual(["B", "E"]);
        expect(findMentions("ask DIPALI", people)[0].text).toBe("DIPALI");
    });
    it("does not guess between two people who share a first name", () => {
        expect(who("Abhijeet can you check?")).toEqual([]);
        expect(who("Abhijeet Umarani can you check?")).toEqual(["D"]);
    });
    it("ignores names inside other words, and takes a typed @ as part of the mention", () => {
        expect(who("the Rajeshwari file")).toEqual([]);
        expect(findMentions("@Rajesh ok", people)).toEqual([{ empno: "A", text: "Rajesh" }]);
    });
    it("lists each person once", () => {
        expect(who("Dipali, Dipali Dongare")).toEqual(["B"]);
    });
});
