import { fireEvent, render, screen } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { rowClickHandler } from "./rowClick";

function Row({ onAction }: { onAction: () => void }) {
  const navigate = useNavigate();
  return (
    <table>
      <tbody>
        <tr className="cursor-pointer" onClick={rowClickHandler(() => navigate("/detail/1"))}>
          <td>
            <Link to="/detail/1">code</Link>
          </td>
          <td>
            <button type="button" onClick={onAction}>
              act
            </button>
          </td>
          <td>cell</td>
        </tr>
      </tbody>
    </table>
  );
}

function renderRow(onAction = vi.fn()) {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<Row onAction={onAction} />} />
        <Route path="/detail/:id" element={<p>detail page</p>} />
      </Routes>
    </MemoryRouter>,
  );
  return onAction;
}

describe("clickable rows", () => {
  it("has a keyboard focusable link that navigates", () => {
    renderRow();
    const link = screen.getByRole("link", { name: "code" });
    link.focus();
    expect(document.activeElement).toBe(link);
    expect(link.getAttribute("href")).toBe("/detail/1");
    fireEvent.click(link);
    expect(screen.getByText("detail page")).toBeTruthy();
  });

  it("navigates on a click in a plain cell", () => {
    renderRow();
    fireEvent.click(screen.getByText("cell"));
    expect(screen.getByText("detail page")).toBeTruthy();
  });

  it("does not navigate when a button in the row is clicked", () => {
    const onAction = renderRow();
    fireEvent.click(screen.getByText("act"));
    expect(onAction).toHaveBeenCalled();
    expect(screen.queryByText("detail page")).toBeNull();
  });
});
