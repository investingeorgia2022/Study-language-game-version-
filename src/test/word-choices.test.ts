import { describe, expect, it } from "vitest";
import { choiceKey, getChoice, isCorrectTranslation, selectChoice, translationOptions } from "@/lib/word-choices";

describe("translation choices", () => {
  it("accepts the contextual answer and rejects another sense", () => {
    expect(isCorrectTranslation(" Hello ", ["hello"])).toBe(true);
    expect(isCorrectTranslation("peace", ["hello"])).toBe(false);
  });
  it("shows at most four distinct genuine options without padding", () => {
    expect(translationOptions(["peace; hello", "peace", "farewell", "wellbeing", "greeting"])).toEqual(["peace", "hello", "farewell", "wellbeing"]);
    expect(translationOptions(["book", "book", ""])).toEqual(["book"]);
  });
  it("stores the chosen meaning for this profile, text and language pair only", () => {
    const key = choiceKey("parent", "שלום עולם", "שלום", "he", "en");
    selectChoice(key, "hello");
    expect(getChoice(key)).toBe("hello");
    expect(getChoice(choiceKey("child", "שלום עולם", "שלום", "he", "en"))).toBeUndefined();
    expect(getChoice(choiceKey("parent", "שלום בית", "שלום", "he", "en"))).toBeUndefined();
    expect(getChoice(choiceKey("parent", "שלום עולם", "שלום", "he", "ka"))).toBeUndefined();
  });
});