import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StageTrack, type TrackStage } from "./stages";

const stages = (count: number): TrackStage[] =>
  Array.from({ length: count }, (_, i) => ({ key: i, kind: "Passed", words: `Stage ${i + 1}, passed` }));

describe("StageTrack", () => {
  it("draws a mark for each stage, and says them all in words", () => {
    const { container } = render(<StageTrack stages={stages(3)} />);

    expect(container.querySelectorAll("svg")).toHaveLength(3);
    expect(screen.getByRole("img", { name: "Stage 1, passed; Stage 2, passed; Stage 3, passed" }).textContent).toBe("");
  });

  it("counts the first ones when there are too many to draw", () => {
    const { container } = render(<StageTrack stages={stages(12)} />);

    expect(container.querySelectorAll("svg")).toHaveLength(5);
    expect(screen.getByRole("img").textContent).toBe("+7");
    expect(screen.getByRole("img").getAttribute("aria-label")).toContain("Stage 1, passed");
  });

  it("draws exactly six", () => {
    const { container } = render(<StageTrack stages={stages(6)} />);

    expect(container.querySelectorAll("svg")).toHaveLength(6);
  });
});
