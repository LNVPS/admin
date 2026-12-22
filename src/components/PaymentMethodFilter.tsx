import clsx from "clsx";
import { describePaymentMethodFilter, paymentMethodLabel } from "../utils/paymentMethodFilter";

interface PaymentMethodFilterProps {
  options: string[];
  selected: string[];
  onChange: (selected: string[]) => void;
}

export function PaymentMethodFilter({ options, selected, onChange }: PaymentMethodFilterProps) {
  const shown = Array.from(new Set([...options, ...selected])).sort((a, b) => a.localeCompare(b));

  const handleToggle = (method: string) => {
    onChange(selected.includes(method) ? selected.filter((m) => m !== method) : [...selected, method]);
  };

  return (
    <fieldset className="min-w-0">
      <legend className="block text-sm font-medium text-gray-300 mb-1">Payment methods</legend>
      <div className="flex flex-wrap gap-2" data-testid="payment-method-filter">
        {shown.map((method) => {
          const isActive = selected.includes(method);
          return (
            <button
              key={method}
              type="button"
              aria-pressed={isActive}
              onClick={() => handleToggle(method)}
              className={clsx(
                "px-3 py-1 rounded-full text-sm border",
                isActive
                  ? "bg-blue-600 border-blue-500 text-white"
                  : "bg-gray-700 border-gray-600 text-gray-300 hover:border-gray-500",
              )}
            >
              {paymentMethodLabel(method)}
            </button>
          );
        })}
        {shown.length === 0 && <span className="text-sm text-gray-500">No payments in range</span>}
        {selected.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="px-2 py-1 text-sm text-blue-400 hover:underline"
          >
            Clear
          </button>
        )}
      </div>
      <p className="text-xs text-gray-500 mt-1">{describePaymentMethodFilter(selected) ?? "All methods"}</p>
    </fieldset>
  );
}
