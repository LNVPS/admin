export function paymentMethodParam(selected: string[]): string | undefined {
  return selected.length > 0 ? [...selected].sort().join(",") : undefined;
}

export function paymentMethodLabel(method: string): string {
  const names: Record<string, string> = { paypal: "PayPal", onchain: "On-chain", fixedfloat: "FixedFloat" };
  return names[method] ?? method.charAt(0).toUpperCase() + method.slice(1);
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
