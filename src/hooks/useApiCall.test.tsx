import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { PaginatedTable } from "../components/PaginatedTable";
import { useApiCall } from "./useApiCall";

describe("useApiCall", () => {
  it("fetches once on mount and not again when the caller rerenders with an equal inline dependency list", async () => {
    const call = vi.fn().mockResolvedValue("ok");
    const { result, rerender } = renderHook(({ id }) => useApiCall(() => call(id), [id, { a: 1 }.a]), {
      initialProps: { id: 1 },
    });
    await waitFor(() => expect(result.current.data).toBe("ok"));
    rerender({ id: 1 });
    rerender({ id: 1 });
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("fetches once more per real dependency change", async () => {
    const call = vi.fn().mockResolvedValue("ok");
    const { result, rerender } = renderHook(({ id }) => useApiCall(() => call(id), [id]), {
      initialProps: { id: 1 },
    });
    await waitFor(() => expect(result.current.data).toBe("ok"));
    rerender({ id: 2 });
    await waitFor(() => expect(call).toHaveBeenCalledTimes(2));
    expect(call).toHaveBeenLastCalledWith(2);
  });

  it("retry fetches once", async () => {
    const call = vi.fn().mockResolvedValue("ok");
    const { result } = renderHook(() => useApiCall(() => call(), []));
    await waitFor(() => expect(result.current.data).toBe("ok"));
    await act(async () => {
      result.current.retry();
    });
    expect(call).toHaveBeenCalledTimes(2);
  });
});

describe("PaginatedTable", () => {
  function Harness({ filter }: { filter: string }) {
    const [tick, setTick] = useState(0);
    return (
      <div>
        <button type="button" onClick={() => setTick(tick + 1)}>
          rerender {tick}
        </button>
        <PaginatedTable<{ id: number }>
          apiCall={(params) => apiCall(filter, params)}
          renderHeader={() => <th>id</th>}
          renderRow={(item) => (
            <tr key={item.id}>
              <td>row {item.id}</td>
            </tr>
          )}
          dependencies={[filter]}
        />
      </div>
    );
  }

  const apiCall = vi.fn();

  it("fetches once on mount, ignores parent rerenders, and refetches once when a filter changes", async () => {
    apiCall.mockReset();
    apiCall.mockResolvedValue({ data: [{ id: 1 }], total: 1, limit: 20, offset: 0 });
    const { rerender } = render(<Harness filter="a" />);
    await waitFor(() => expect(screen.getByText("row 1")).toBeTruthy());
    expect(apiCall).toHaveBeenCalledTimes(1);

    screen.getByText("rerender 0").click();
    await waitFor(() => expect(screen.getByText("rerender 1")).toBeTruthy());
    expect(apiCall).toHaveBeenCalledTimes(1);

    rerender(<Harness filter="b" />);
    await waitFor(() => expect(apiCall).toHaveBeenCalledTimes(2));
    expect(apiCall).toHaveBeenLastCalledWith("b", { limit: 20, offset: 0 });
  });
});
