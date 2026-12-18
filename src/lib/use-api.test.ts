import { beforeEach, describe, expect, it, vi } from "vitest";

const { api } = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("@/lib/api", () => ({ api }));

import { clearApiCache, mutate, revalidate } from "./use-api";

describe("useApi cache", () => {
  beforeEach(() => {
    clearApiCache();
    api.mockReset();
  });

  it("asks once when several components want the same path", async () => {
    api.mockResolvedValue([1]);
    await Promise.all([revalidate("/api/x"), revalidate("/api/x")]);
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("drops an answer that arrives after the account changed", async () => {
    let answer!: (value: unknown) => void;
    api.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const pending = revalidate("/api/x");
    clearApiCache();
    answer(["of the previous account"]);
    await pending;

    const update = vi.fn((data: unknown) => data);
    mutate("/api/x", update);
    expect(update).not.toHaveBeenCalled();
  });
});
