export function paymentMethodParam(selected: string[]): string | undefined {
  return selected.length > 0 ? [...selected].sort().join(",") : undefined;
}

import { AdminPaymentMethod } from "../lib/api";

const PAYMENT_METHOD_LABELS: Record<AdminPaymentMethod, string> = {
  [AdminPaymentMethod.LIGHTNING]: "Lightning",
  [AdminPaymentMethod.REVOLUT]: "Revolut",
  [AdminPaymentMethod.PAYPAL]: "PayPal",
  [AdminPaymentMethod.STRIPE]: "Stripe",
  [AdminPaymentMethod.ONCHAIN]: "On-chain (Bitcoin)",
  [AdminPaymentMethod.CREDIT]: "Account credit",
  [AdminPaymentMethod.FIXEDFLOAT]: "FixedFloat",
  [AdminPaymentMethod.GATEWAY]: "Payment gateway",
};

export function paymentMethodLabel(method: string): string {
  const key = method === "on_chain" ? AdminPaymentMethod.ONCHAIN : method;
  return PAYMENT_METHOD_LABELS[key as AdminPaymentMethod] ?? method;
}

export function describePaymentMethodFilter(selected: string[]): string | null {
  if (selected.length === 0) return null;
  const labels = [...selected].sort().map(paymentMethodLabel);
  const joined = labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
  return `${joined} only`;
}

export function csvFileSuffix(selected: string[]): string {
  return selected.length > 0 ? `-${[...selected].sort().join("+")}` : "";
}
