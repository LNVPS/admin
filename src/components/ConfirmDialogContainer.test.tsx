import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { confirmDialog, promptDialog } from "../services/confirmService";
import { ConfirmDialogContainer } from "./ConfirmDialogContainer";

describe("ConfirmDialogContainer", () => {
  it("confirm resolves true on confirm and false on cancel", async () => {
    render(<ConfirmDialogContainer />);
    let p!: Promise<boolean>;
    act(() => {
      p = confirmDialog({ title: "Delete", message: "Sure?", confirmText: "Yes" });
    });
    fireEvent.click(await screen.findByText("Yes"));
    expect(await p).toBe(true);
    expect(screen.queryByText("Sure?")).toBeNull();

    act(() => {
      p = confirmDialog({ title: "Delete", message: "Again?" });
    });
    fireEvent.click(await screen.findByText("Cancel"));
    expect(await p).toBe(false);
  });

  it("prompt resolves typed text and null on cancel", async () => {
    render(<ConfirmDialogContainer />);
    let p!: Promise<string | null>;
    act(() => {
      p = promptDialog({ title: "Reason", defaultValue: "abc" });
    });
    const input = (await screen.findByRole("textbox")) as HTMLInputElement;
    expect(input.value).toBe("abc");
    fireEvent.change(input, { target: { value: "because" } });
    fireEvent.click(screen.getByText("OK"));
    expect(await p).toBe("because");

    act(() => {
      p = promptDialog({ title: "Reason" });
    });
    await screen.findByRole("textbox");
    fireEvent.click(screen.getByText("Cancel"));
    expect(await p).toBeNull();
  });

  it("required prompt blocks empty and whitespace values", async () => {
    render(<ConfirmDialogContainer />);
    let p!: Promise<string | null>;
    let settled = false;
    act(() => {
      p = promptDialog({ title: "Reason", required: true });
      p.then(() => {
        settled = true;
      });
    });
    const input = (await screen.findByRole("textbox")) as HTMLInputElement;
    const ok = screen.getByText("OK") as HTMLButtonElement;
    expect(ok.disabled).toBe(true);
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.change(input, { target: { value: "   " } });
    expect(ok.disabled).toBe(true);
    fireEvent.keyDown(input, { key: "Enter" });
    await Promise.resolve();
    expect(settled).toBe(false);
    fireEvent.change(input, { target: { value: "why" } });
    expect(ok.disabled).toBe(false);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(await p).toBe("why");
  });
});
