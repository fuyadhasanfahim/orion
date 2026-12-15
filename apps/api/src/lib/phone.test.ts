import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeBangladeshPhone } from "./phone.js";

test("the three shapes staff type all normalize to +8801…", () => {
    for (const input of ["01712345678", "8801712345678", "+8801712345678", "017-1234 5678"]) {
        assert.equal(normalizeBangladeshPhone(input), "+8801712345678", input);
    }
});

test("anything else is rejected rather than guessed", () => {
    for (const input of [
        "",
        "1712345678",
        "01212345678",
        "0171234567",
        "+44 7700 900123",
        "880171234567",
    ]) {
        assert.equal(normalizeBangladeshPhone(input), null, input);
    }
});
