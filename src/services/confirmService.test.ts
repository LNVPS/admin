import { describe, expect, it, vi } from "vitest";
import { confirmDialog, confirmService, promptDialog } from "./confirmService";

describe("confirmService", () => {
  it("confirm resolves true then false for a later request", async () => {
    const listener = vi.fn();
    const unsubscribe = confirmService.subscribe(listener);
    const first = confirmDialog({ title: "t", message: "m" });
    expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "confirm" }));
    confirmService.resolveCurrent(true);
    expect(await first).toBe(true);
    expect(listener).toHaveBeenLastCalledWith(null);

    const second = confirmDialog({ title: "t", message: "m" });
    confirmService.resolveCurrent(false);
    expect(await second).toBe(false);
    unsubscribe();
  });

  it("prompt resolves the text or null", async () => {
    const a = promptDialog({ title: "t" });
    confirmService.resolveCurrent("reason");
    expect(await a).toBe("reason");
    const b = promptDialog({ title: "t" });
    confirmService.resolveCurrent(null);
    expect(await b).toBeNull();
  });

  it("resolveCurrent without a dialog does nothing", () => {
    expect(() => confirmService.resolveCurrent(true)).not.toThrow();
  });

  it("unsubscribed listeners are not notified", () => {
    const listener = vi.fn();
    const unsubscribe = confirmService.subscribe(listener);
    unsubscribe();
    listener.mockClear();
    void confirmDialog({ title: "t", message: "m" });
    expect(listener).not.toHaveBeenCalled();
    confirmService.resolveCurrent(false);
  });

  it("assigns increasing ids", () => {
    const seen: number[] = [];
    const unsubscribe = confirmService.subscribe((r) => {
      if (r) seen.push(r.id);
    });
    void confirmDialog({ title: "t", message: "m" });
    confirmService.resolveCurrent(false);
    void confirmDialog({ title: "t", message: "m" });
    confirmService.resolveCurrent(false);
    unsubscribe();
    expect(seen[1]).toBeGreaterThan(seen[0]);
  });
});
