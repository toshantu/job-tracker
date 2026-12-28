import { describe, expect, it, vi } from "vitest";
import { deferred } from "@/test/support";
import { createSaveQueue } from "./save-queue";

describe("createSaveQueue", () => {
  it("starts a save only when the one before it is done, and hands back each answer", async () => {
    const inOrder = createSaveQueue();
    const first = deferred<string>();
    const second = vi.fn(async () => "second");

    const answers = Promise.all([inOrder(5, () => first.promise), inOrder(5, second)]);
    await Promise.resolve();
    expect(second).not.toHaveBeenCalled();

    first.resolve("first");
    expect(await answers).toEqual(["first", "second"]);
  });

  it("does not hold up other applications", async () => {
    const inOrder = createSaveQueue();
    void inOrder(5, () => new Promise(() => undefined));

    expect(await inOrder(6, async () => "done")).toBe("done");
  });
});
