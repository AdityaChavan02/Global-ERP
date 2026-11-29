import { afterEach, describe, expect, it } from "vitest";
import { loginMailbox } from "../../src/utils/mailbox";

/** A sign-in name is not always a mailbox: codes and passwords must never be sent into one that does not exist. */
describe("loginMailbox", () => {
    afterEach(() => { delete process.env.LOGIN_ONLY_DOMAINS; });

    it("treats a real-looking address as a mailbox by default", () => {
        expect(loginMailbox("asha@company.com")).toBe("asha@company.com");
    });
    it("never mails the internal domains", () => {
        expect(loginMailbox("asha@erp.local")).toBeNull();
    });
    it("does not mail a domain listed as sign-in only, whatever its letters' case", () => {
        process.env.LOGIN_ONLY_DOMAINS = " Company.com , other.in";
        expect(loginMailbox("asha@COMPANY.com")).toBeNull();
        expect(loginMailbox("asha@other.in")).toBeNull();
        expect(loginMailbox("asha@personal.com")).toBe("asha@personal.com");
        expect(loginMailbox("asha@sub.company.com")).toBe("asha@sub.company.com");
    });
    it("refuses empty or malformed addresses", () => {
        expect(loginMailbox("")).toBeNull();
        expect(loginMailbox(null)).toBeNull();
        expect(loginMailbox("a@b.com, c@d.com")).toBeNull();
    });
});
