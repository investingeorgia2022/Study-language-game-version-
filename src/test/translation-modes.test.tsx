import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { ReaderText } from "@/components/lv/reader/ReaderText";
import { LangProvider } from "@/lib/i18n";
import { getSettings, setSettings, type TranslationMode } from "@/lib/settings";
import { toParagraphs } from "@/lib/text";
import { request } from "@/lib/translation-service";

beforeAll(() => {
  Element.prototype.scrollIntoView = () => {};
});

afterEach(() => {
  cleanup();
  setSettings({ translationMode: "all" });
});

function renderReader(translationMode: TranslationMode, active: number) {
  const text = "שלום עולם";
  const paras = toParagraphs(text);
  // Populate local dictionary entries synchronously (aiAllowed = false uses local dictionary).
  request([{ text: "שלום", src: "he" }, { text: "עולם", src: "he" }], () => "ka", text, false);
  return render(
    <LangProvider initial="ka">
      <ReaderText
        paras={paras}
        active={active}
        fontSize={24}
        preferred="ka"
        translationMode={translationMode}
        onSelect={() => {}}
        text={text}
        profileId="test"
        aiAllowed={false}
      />
    </LangProvider>,
  );
}

describe("reader translation modes", () => {
  it("syncs translationMode and showTranslation in settings", () => {
    setSettings({ translationMode: "full" });
    expect(getSettings().translationMode).toBe("full");
    expect(getSettings().showTranslation).toBe(true);

    setSettings({ translationMode: "current" });
    expect(getSettings().translationMode).toBe("current");
    expect(getSettings().showTranslation).toBe(true);

    setSettings({ translationMode: "off" });
    expect(getSettings().translationMode).toBe("off");
    expect(getSettings().showTranslation).toBe(false);

    setSettings({ showTranslation: true });
    expect(getSettings().translationMode).toBe("all");
  });

  it("shows bubbles above all words in 'all' mode", () => {
    const { container } = renderReader("all", 0);
    const w0 = container.querySelector('[data-word="0"]');
    const w1 = container.querySelector('[data-word="1"]');
    expect(w0?.querySelector('[dir="auto"]')).not.toBeNull();
    expect(w1?.querySelector('[dir="auto"]')).not.toBeNull();
  });

  it("shows a bubble only above the active word in 'current' mode", () => {
    const first = renderReader("current", 0);
    expect(first.container.querySelector('[data-word="0"] [dir="auto"]')).not.toBeNull();
    expect(first.container.querySelector('[data-word="1"] [dir="auto"]')).toBeNull();
    first.unmount();

    const second = renderReader("current", 1);
    expect(second.container.querySelector('[data-word="0"] [dir="auto"]')).toBeNull();
    expect(second.container.querySelector('[data-word="1"] [dir="auto"]')).not.toBeNull();
  });

  it("hides per-word bubbles in 'full' and 'off' modes", () => {
    for (const mode of ["full", "off"] as const) {
      const res = renderReader(mode, 0);
      expect(res.container.querySelector('[data-word="0"] [dir="auto"]')).toBeNull();
      expect(res.container.querySelector('[data-word="1"] [dir="auto"]')).toBeNull();
      res.unmount();
    }
  });
});