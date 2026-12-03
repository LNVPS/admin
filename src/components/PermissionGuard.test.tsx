import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoginState } from "../lib/login";
import { PermissionGuard } from "./PermissionGuard";

function grant(permissions: string[]) {
  vi.spyOn(LoginState, "getRoles").mockReturnValue([
    {
      role: { id: 1, name: "ops", permissions } as never,
      assigned_at: "",
      assigned_by: null,
      expires_at: null,
      is_active: true,
    } as never,
  ]);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("PermissionGuard", () => {
  it("renders children when any required permission is held", () => {
    grant(["users::view"]);
    render(
      <PermissionGuard requiredPermissions={["vms::view", "users::view"]}>
        <div>secret</div>
      </PermissionGuard>,
    );
    expect(screen.getByText("secret")).toBeTruthy();
    expect(screen.queryByText("Access Denied")).toBeNull();
  });

  it("shows Access Denied listing required permissions when none held", () => {
    grant(["hosts::view"]);
    render(
      <PermissionGuard requiredPermissions={["vms::view", "users::view"]}>
        <div>secret</div>
      </PermissionGuard>,
    );
    expect(screen.queryByText("secret")).toBeNull();
    expect(screen.getByText("Access Denied")).toBeTruthy();
    expect(screen.getByText("Required permissions: vms::view, users::view")).toBeTruthy();
  });

  it("denies when the user has no roles", () => {
    vi.spyOn(LoginState, "getRoles").mockReturnValue(null);
    render(
      <PermissionGuard requiredPermissions={["users::view"]}>
        <div>secret</div>
      </PermissionGuard>,
    );
    expect(screen.queryByText("secret")).toBeNull();
  });

  it("renders the fallback instead of Access Denied", () => {
    grant([]);
    render(
      <PermissionGuard requiredPermissions={["users::view"]} fallback={<span>nope</span>}>
        <div>secret</div>
      </PermissionGuard>,
    );
    expect(screen.getByText("nope")).toBeTruthy();
    expect(screen.queryByText("Access Denied")).toBeNull();
    expect(screen.queryByText("secret")).toBeNull();
  });
});
