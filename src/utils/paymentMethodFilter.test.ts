import { describe, expect, it } from "vitest";
import { AdminPaymentMethod } from "../lib/api";
import {
  csvFileSuffix,
  describePaymentMethodFilter,
  paymentMethodLabel,
  paymentMethodParam,
} from "./paymentMethodFilter";

describe("payment method labels", () => {
  it.each(Object.values(AdminPaymentMethod))("labels %s", (method) => {
    expect(paymentMethodLabel(method)).not.toBe(method);
  });

  it("labels the on_chain payment record spelling like onchain", () => {
    expect(paymentMethodLabel("on_chain")).toBe(paymentMethodLabel("onchain"));
  });
});

describe("payment method filter helpers", () => {
  it("sends nothing for an empty selection", () => {
    expect(paymentMethodParam([])).toBeUndefined();
    expect(describePaymentMethodFilter([])).toBeNull();
    expect(csvFileSuffix([])).toBe("");
  });

  it("sorts and joins the selection", () => {
    expect(paymentMethodParam(["revolut", "lightning"])).toBe("lightning,revolut");
    expect(csvFileSuffix(["revolut", "lightning"])).toBe("-lightning+revolut");
  });

  it("words the filter", () => {
    expect(describePaymentMethodFilter(["lightning"])).toBe("Lightning only");
    expect(describePaymentMethodFilter(["revolut", "lightning"])).toBe("Lightning and Revolut only");
    expect(describePaymentMethodFilter(["stripe", "revolut", "lightning"])).toBe("Lightning, Revolut and Stripe only");
  });
});
