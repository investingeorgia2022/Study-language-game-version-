import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useReadingEngine } from "@/components/lv/reader/useReadingEngine";

class Utterance {
  text: string;
  lang = "";
  rate = 1;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  constructor(text: string) { this.text = text; }
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("reader speech timing", () => {
  it("waits for translations and advances each word without boundary events", async () => {
    const spoken: Utterance[] = [];
    vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
    vi.stubGlobal("speechSynthesis", { cancel: () => {}, getVoices: () => [], speak: (u: Utterance) => { spoken.push(u); } });
    const ready: (() => void)[] = [];
    const prepare = () => new Promise<void>((resolve) => { ready.push(resolve); });
    const { result } = renderHook(() => useReadingEngine("שלום עולם", 0, prepare));
    act(() => result.current.setMode("audio"));
    act(() => result.current.play());
    expect(spoken).toHaveLength(0);
    await act(async () => ready[0]?.());
    await waitFor(() => expect(spoken).toHaveLength(1));
    expect(spoken[0]?.text.trim()).toBe("שלום");
    act(() => spoken[0]?.onstart?.());
    expect(result.current.active).toBe(0);
    expect(result.current.sync).toBe("word");
    act(() => spoken[0]?.onend?.());
    expect(spoken).toHaveLength(1);
    await act(async () => ready[2]?.());
    await waitFor(() => expect(spoken).toHaveLength(2));
    expect(spoken[1]?.text.trim()).toBe("עולם");
    act(() => spoken[1]?.onstart?.());
    expect(result.current.active).toBe(1);
    act(() => spoken[1]?.onend?.());
    expect(result.current.playing).toBe(false);
  });
  it("never starts delayed speech after pause", async () => {
    const spoken: Utterance[] = [];
    vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
    vi.stubGlobal("speechSynthesis", { cancel: () => {}, getVoices: () => [], speak: (u: Utterance) => { spoken.push(u); } });
    let release: (() => void) | undefined;
    const { result } = renderHook(() => useReadingEngine("שלום", 0, () => new Promise<void>((resolve) => { release = resolve; })));
    act(() => result.current.setMode("audio"));
    act(() => result.current.play());
    act(() => result.current.pause());
    await act(async () => release?.());
    expect(spoken).toHaveLength(0);
    expect(result.current.playing).toBe(false);
  });
});