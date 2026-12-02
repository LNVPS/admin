import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmDialogContainer } from "../components/ConfirmDialogContainer";
import { BulkMessagePage } from "./BulkMessagePage";

const sendBulkMessage = vi.fn();

vi.mock("../hooks/useAdminApi", () => {
  const api = {
    getHosts: async () => ({ data: [] }),
    getRegions: async () => ({ data: [] }),
    sendBulkMessage: (...args: unknown[]) => sendBulkMessage(...args),
  };
  return { useAdminApi: () => api };
});

const result = {
  job_dispatched: false,
  job_id: null,
  recipient_count: 1204,
  reachable_count: 1200,
  channel_counts: {},
  unreachable_users: [],
};

function renderPage() {
  return render(
    <>
      <BulkMessagePage />
      <ConfirmDialogContainer />
    </>,
  );
}

function fill() {
  fireEvent.change(screen.getByLabelText("Subject *"), { target: { value: "Maintenance" } });
  fireEvent.change(screen.getByLabelText("Message *"), { target: { value: "Downtime tonight" } });
}

async function preview() {
  fireEvent.click(screen.getByRole("button", { name: /Preview recipients/ }));
  await screen.findByText("Recipients matched");
}

function sendButton() {
  return screen.getByRole("button", { name: /Send Bulk Message/ }) as HTMLButtonElement;
}

beforeEach(() => {
  sendBulkMessage.mockReset();
  sendBulkMessage.mockResolvedValue(result);
});

describe("BulkMessagePage", () => {
  it("disables Send until a preview exists", () => {
    renderPage();
    fill();
    expect(sendButton().disabled).toBe(true);
  });

  it("opens a dialog naming the audience and count without sending", async () => {
    renderPage();
    fill();
    await preview();
    expect(sendButton().disabled).toBe(false);
    sendBulkMessage.mockClear();
    fireEvent.click(sendButton());
    await screen.findByText(/Send "Maintenance" to 1,204 users \(all active customers\)\?/);
    expect(sendBulkMessage).not.toHaveBeenCalled();
  });

  it("sends nothing on cancel and once on confirm with the same body", async () => {
    renderPage();
    fill();
    await preview();
    sendBulkMessage.mockClear();
    fireEvent.click(sendButton());
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByText(/to 1,204 users/)).toBeNull());
    expect(sendBulkMessage).not.toHaveBeenCalled();

    fireEvent.click(sendButton());
    fireEvent.click(await screen.findByRole("button", { name: "Send" }));
    await waitFor(() => expect(sendBulkMessage).toHaveBeenCalledTimes(1));
    expect(sendBulkMessage).toHaveBeenCalledWith({ subject: "Maintenance", message: "Downtime tonight" });
  });

  it("disables Send again after the message is edited", async () => {
    renderPage();
    fill();
    await preview();
    expect(sendButton().disabled).toBe(false);
    fireEvent.change(screen.getByLabelText("Message *"), { target: { value: "Changed" } });
    expect(sendButton().disabled).toBe(true);
  });
});
