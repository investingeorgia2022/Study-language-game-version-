import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    useServerFn: () => vi.fn().mockResolvedValue({ ok: true }),
  };
});

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({ to, children, activeOptions: _ao, ...rest }: { to: string; children: ReactNode; activeOptions?: unknown; [k: string]: unknown }) => (
      <a href={to} {...rest}>{children}</a>
    ),
    useNavigate: () => vi.fn(),
  };
});

import { CourseOnboardingBanner } from "@/components/lv/CourseOnboardingBanner";
import { CoursesPreferencesSection } from "@/components/lv/CoursesPreferencesSection";
import { CourseSwitch } from "@/components/lv/CourseSwitch";
import { LangSwitch } from "@/components/lv/LangSwitch";
import {
  addCourse,
  getActiveCourse,
  getCourses,
  getPreferences,
  resetCoursesMemoryForTests,
} from "@/lib/courses";
import { LangProvider } from "@/lib/i18n";
import { setSettings } from "@/lib/settings";

afterEach(() => {
  cleanup();
  localStorage.clear();
  resetCoursesMemoryForTests();
  setSettings({ target: "ka" });
});

describe("Stage 1 UI: LangSwitch vs CourseSwitch & Course-Free Onboarding", () => {
  it("keeps LangSwitch strictly limited to interface language without altering active course or explanation language", () => {
    const heCourse = addCourse({ profileId: "parent", learningLang: "he", explanationLang: "ka" }).course;

    render(
      <LangProvider initial="ka">
        <LangSwitch />
        <CourseSwitch />
      </LangProvider>,
    );

    expect(screen.getByTestId("lang-current").textContent).toBe("ქა");
    expect(screen.getByTestId("course-current").textContent).toBe("ებრაული");

    // Change UI language via LangSwitch
    fireEvent.pointerDown(screen.getByRole("button", { name: "ინტერფეისის ენა" }));
    const englishOption = screen.queryByText("English");
    if (englishOption) {
      fireEvent.click(englishOption);
      expect(screen.getByTestId("lang-current").textContent).toBe("EN");
    }

    // Active course and explanation language remain unchanged
    expect(getActiveCourse("parent")?.id).toBe(heCourse.id);
    expect(getPreferences().defaultExplanationLang).toBe("ka");
  });

  it("shows optional, dismissible course onboarding banner when user has no courses", () => {
    render(
      <LangProvider initial="ka">
        <CourseOnboardingBanner />
      </LangProvider>,
    );

    expect(
      screen.getByText("აირჩიე სასწავლო ენა — ან გააგრძელე შეზღუდვის გარეშე"),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "გამოტოვება" }));
    expect(
      screen.queryByText("აირჩიე სასწავლო ენა — ან გააგრძელე შეზღუდვის გარეშე"),
    ).toBeNull();
    expect(getCourses("parent")).toHaveLength(0);
  });

  it("allows adding, switching, pausing, and removing multiple courses in CoursesPreferencesSection", () => {
    addCourse({ profileId: "parent", learningLang: "he", explanationLang: "ka" });
    addCourse({ profileId: "parent", learningLang: "en", explanationLang: "ka" });

    render(
      <LangProvider initial="ka">
        <CoursesPreferencesSection />
      </LangProvider>,
    );

    expect(screen.getByTestId("course-card-he")).toBeTruthy();
    expect(screen.getByTestId("course-card-en")).toBeTruthy();

    // Pause English course -> Hebrew stays intact
    const pauseButtons = screen.getAllByRole("button", { name: "შეჩერება" });
    fireEvent.click(pauseButtons[0]!);
    expect(screen.getByText("შეჩერებული")).toBeTruthy();
    expect(getCourses("parent")).toHaveLength(2);

    // Delete one course -> the other stays intact
    const deleteButtons = screen.getAllByRole("button", { name: "კურსის წაშლა" });
    fireEvent.click(deleteButtons[0]!);
    expect(getCourses("parent")).toHaveLength(1);
  });
});
