import { expect, it } from "vitest";

import type { FieldValue, RejectedOut } from "@/lib/api/types";
import { splitRejected } from "@/lib/session/rejected";

const rej = (field: string, utterance_id: string): RejectedOut => ({
  field, value: 1, quote: "q", utterance_id, reason: "binding",
});
const dictated = (uid: string): FieldValue => ({
  value: 60, unit: "%", status: "recorded", source: "dictation",
  evidence: [{ utterance_id: uid, quote: "q" }], warnings: [],
});
const seqs = { u3: 3, u5: 5 };

it("rejection superseded by a newer accepted value goes to history", () => {
  const out = splitRejected([rej("lvef", "u3")], { lvef: dictated("u5") }, seqs);
  expect(out).toEqual({ review: [], history: [rej("lvef", "u3")] });
});

it("rejection newer than the accepted value stays in review", () => {
  const out = splitRejected([rej("lvef", "u5")], { lvef: dictated("u3") }, seqs);
  expect(out).toEqual({ review: [rej("lvef", "u5")], history: [] });
});

it("rejected conclusion always stays in review", () => {
  const out = splitRejected([rej("conclusions", "u3")], { conclusions: dictated("u5") }, seqs);
  expect(out.review).toHaveLength(1);
});

it("manual value supersedes a rejection; unknown seq stays in review", () => {
  const manual: FieldValue = { ...dictated("u5"), source: "manual", evidence: [], reviewed_rejections: ["u3"] };
  expect(splitRejected([rej("lvef", "u3")], { lvef: manual }, seqs).history).toHaveLength(1);
  expect(splitRejected([rej("lvef", "u5")], { lvef: manual }, seqs).review).toHaveLength(1);
  expect(splitRejected([rej("lvef", "u9")], { lvef: dictated("u5") }, seqs).review).toHaveLength(1);
});
