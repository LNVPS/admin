import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PricingModal } from "./PricingModal";

vi.mock("../hooks/useAdminApi", () => ({ useAdminApi: () => ({}) }));
vi.mock("../hooks/useCachedRegions", () => ({ useCachedRegions: () => ({ data: [] }) }));

describe("PricingModal labels", () => {
  it("binds labels to their controls", () => {
    render(<PricingModal isOpen={true} onClose={() => {}} onSuccess={() => {}} />);
    expect(screen.getByLabelText("Name")).toBeInstanceOf(HTMLInputElement);
    expect(screen.getByLabelText("Region")).toBeInstanceOf(HTMLSelectElement);
    expect(screen.getByLabelText("Bill every")).toBeInstanceOf(HTMLInputElement);
  });
});
