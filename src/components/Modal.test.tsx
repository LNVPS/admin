import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Modal } from "./Modal";
import { SimpleModal } from "./SimpleModal";

describe("Modal", () => {
  it("closes on Escape", () => {
    const onClose = vi.fn();
    render(
      <Modal isOpen onClose={onClose} title="Hello">
        <p>body</p>
      </Modal>,
    );
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("does not close on a click inside", () => {
    const onClose = vi.fn();
    render(
      <Modal isOpen onClose={onClose} title="Hello">
        <p>body</p>
      </Modal>,
    );
    fireEvent.click(screen.getByText("body"));
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("SimpleModal", () => {
  it("closes on backdrop click through a labelled button", () => {
    const onClose = vi.fn();
    render(
      <SimpleModal isOpen onClose={onClose} title="Hello">
        <p>body</p>
      </SimpleModal>,
    );
    fireEvent.click(screen.getByLabelText("Close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape", () => {
    const onClose = vi.fn();
    render(
      <SimpleModal isOpen onClose={onClose} title="Hello">
        <p>body</p>
      </SimpleModal>,
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("does not close on a click inside", () => {
    const onClose = vi.fn();
    render(
      <SimpleModal isOpen onClose={onClose} title="Hello">
        <p>body</p>
      </SimpleModal>,
    );
    fireEvent.click(screen.getByText("body"));
    expect(onClose).not.toHaveBeenCalled();
  });
});
