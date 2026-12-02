import {
  BoltIcon,
  CheckCircleIcon,
  CreditCardIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";
import { useEffect, useId, useState } from "react";
import { Button } from "../components/Button";
import { GatewayConfigForm } from "../components/GatewayConfigForm";
import { GatewayPanel } from "../components/GatewayPanel";
import { Modal } from "../components/Modal";
import { PaginatedTable } from "../components/PaginatedTable";
import { StatsHeader } from "../components/StatsHeader";
import { useAdminApi } from "../hooks/useAdminApi";
import type {
  AdminCompanyInfo,
  AdminPaymentMethodConfigInfo,
  BitvoraProviderConfig,
  GatewayProviderConfig,
  LndProviderConfig,
  OnChainAddressType,
  OnChainProviderConfig,
  PaypalProviderConfig,
  ProviderConfig,
  RevolutProviderConfig,
  SanitizedProviderConfig,
  StripeProviderConfig,
} from "../lib/api";
import { AdminPaymentMethod, PaymentProviderType } from "../lib/api";
import { confirmDialog } from "../services/confirmService";
import { toastService } from "../services/toastService";
import { CURRENCIES, formatCurrency, fromSmallestUnits, parseRate, toSmallestUnits } from "../utils/currency";
import {
  confirmGatewayEnable,
  emptyGatewayConfig,
  GATEWAY_ENABLE_GUARD,
  GATEWAY_SECRET_FIELDS,
  gatewayConfigForSubmit,
  gatewayConfigFromSanitized,
  gatewayHandleLabel,
} from "../utils/gateway";

// Helper to get display name for payment method
function getPaymentMethodName(method: AdminPaymentMethod): string {
  const names: Record<AdminPaymentMethod, string> = {
    [AdminPaymentMethod.LIGHTNING]: "Lightning",
    [AdminPaymentMethod.REVOLUT]: "Revolut",
    [AdminPaymentMethod.PAYPAL]: "PayPal",
    [AdminPaymentMethod.STRIPE]: "Stripe",
    [AdminPaymentMethod.ONCHAIN]: "On-chain (Bitcoin)",
    [AdminPaymentMethod.CREDIT]: "Account credit",
    [AdminPaymentMethod.FIXEDFLOAT]: "FixedFloat",
    [AdminPaymentMethod.GATEWAY]: "Payment gateway",
  };
  return names[method] || method;
}

// Helper to get display name for provider type
function getProviderTypeName(type: PaymentProviderType): string {
  const names: Record<PaymentProviderType, string> = {
    [PaymentProviderType.LND]: "LND",
    [PaymentProviderType.BITVORA]: "Bitvora",
    [PaymentProviderType.REVOLUT]: "Revolut",
    [PaymentProviderType.STRIPE]: "Stripe",
    [PaymentProviderType.PAYPAL]: "PayPal",
    [PaymentProviderType.ONCHAIN]: "On-chain (LND)",
    [PaymentProviderType.GATEWAY]: "Payment gateway",
  };
  return names[type] || type;
}

// Helper to get provider types for a payment method
function getProviderTypesForMethod(method: AdminPaymentMethod): PaymentProviderType[] {
  switch (method) {
    case AdminPaymentMethod.LIGHTNING:
      return [PaymentProviderType.LND]; // Bitvora is disabled
    case AdminPaymentMethod.REVOLUT:
      return [PaymentProviderType.REVOLUT];
    case AdminPaymentMethod.STRIPE:
      return [PaymentProviderType.STRIPE];
    case AdminPaymentMethod.PAYPAL:
      return [PaymentProviderType.PAYPAL];
    case AdminPaymentMethod.ONCHAIN:
      return [PaymentProviderType.ONCHAIN];
    case AdminPaymentMethod.GATEWAY:
      return [PaymentProviderType.GATEWAY];
    default:
      return [];
  }
}

// Helper to get icon color for payment method
function getPaymentMethodColor(method: AdminPaymentMethod): string {
  switch (method) {
    case AdminPaymentMethod.LIGHTNING:
      return "text-yellow-400";
    case AdminPaymentMethod.REVOLUT:
      return "text-blue-400";
    case AdminPaymentMethod.STRIPE:
      return "text-purple-400";
    case AdminPaymentMethod.PAYPAL:
      return "text-blue-500";
    case AdminPaymentMethod.ONCHAIN:
      return "text-orange-400";
    case AdminPaymentMethod.GATEWAY:
      return "text-emerald-400";
    default:
      return "text-gray-400";
  }
}

export function PaymentMethodsPage() {
  const adminApi = useAdminApi();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedConfig, setSelectedConfig] = useState<AdminPaymentMethodConfigInfo | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [companies, setCompanies] = useState<AdminCompanyInfo[]>([]);

  // Load companies on mount for name lookup
  useEffect(() => {
    const loadCompanies = async () => {
      try {
        const response = await adminApi.getCompanies({ limit: 100 });
        setCompanies(response.data);
      } catch (error) {
        console.error("Failed to load companies:", error);
      }
    };
    loadCompanies();
  }, [adminApi]);

  // Create a lookup map for company names
  const companyNameMap = new Map(companies.map((c) => [c.id, c.name]));

  const refreshData = () => {
    setRefreshTrigger((prev) => prev + 1);
  };

  const handleEdit = (config: AdminPaymentMethodConfigInfo) => {
    setSelectedConfig(config);
    setShowEditModal(true);
  };

  const handleToggleEnabled = async (config: AdminPaymentMethodConfigInfo) => {
    const enabling = !config.enabled;
    if (enabling && config.provider_type === PaymentProviderType.GATEWAY && !(await confirmGatewayEnable())) {
      return;
    }
    try {
      await adminApi.updatePaymentMethodConfig(config.id, { enabled: enabling });
      refreshData();
    } catch (err) {
      toastService.error(
        enabling ? "Could not enable payment method" : "Could not disable payment method",
        err instanceof Error ? err.message : undefined,
      );
    }
  };

  const handleDelete = async (config: AdminPaymentMethodConfigInfo) => {
    if (
      await confirmDialog({
        title: "Delete Payment Method",
        message: `Are you sure you want to delete payment method "${config.name}"?`,
      })
    ) {
      try {
        await adminApi.deletePaymentMethodConfig(config.id);
        refreshData();
      } catch (error) {
        console.error("Failed to delete payment method config:", error);
      }
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString();
  };

  const renderHeader = () => (
    <>
      <th className="w-16">ID</th>
      <th>Name &amp; Company</th>
      <th>Payment Method</th>
      <th>Processing Fee</th>
      <th>Status &amp; Created</th>
      <th className="text-right">Actions</th>
    </>
  );

  const renderRow = (config: AdminPaymentMethodConfigInfo, index: number) => {
    const companyLabel =
      config.company_name || companyNameMap.get(config.company_id) || `Company #${config.company_id}`;
    return (
      <tr key={config.id || index}>
        <td className="whitespace-nowrap align-top text-white">{config.id}</td>
        {/* Name + company */}
        <td className="align-top">
          <div className="min-w-0 max-w-[18rem]">
            <div className="truncate font-medium text-white" title={config.name}>
              {config.name}
            </div>
            <div className="mt-0.5 truncate text-xs text-slate-400" title={companyLabel}>
              {companyLabel}
            </div>
          </div>
        </td>
        {/* Payment method + provider + currencies */}
        <td className="align-top">
          <div className="min-w-0 max-w-[16rem]">
            <div className="flex items-center gap-2">
              {config.payment_method === AdminPaymentMethod.LIGHTNING ? (
                <BoltIcon className={`h-5 w-5 shrink-0 ${getPaymentMethodColor(config.payment_method)}`} />
              ) : (
                <CreditCardIcon className={`h-5 w-5 shrink-0 ${getPaymentMethodColor(config.payment_method)}`} />
              )}
              <span className="text-gray-300">{getPaymentMethodName(config.payment_method)}</span>
              {getProviderTypesForMethod(config.payment_method).length > 1 && (
                <span className="rounded bg-slate-700 px-2 py-0.5 font-mono text-xs">
                  {getProviderTypeName(config.provider_type)}
                </span>
              )}
            </div>
            {config.config?.type === "gateway" && (
              <div className="mt-1 flex flex-wrap gap-1" data-testid="gateway-handles">
                {config.config.handles.length > 0 ? (
                  config.config.handles.map((h) => (
                    <span key={h} className="rounded bg-emerald-900/40 px-1.5 py-0.5 text-xs text-emerald-300">
                      {gatewayHandleLabel(h)}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-400">Handles nothing yet</span>
                )}
              </div>
            )}
            {config.supported_currencies && config.supported_currencies.length > 0 && (
              <div className="mt-1 truncate text-xs text-slate-400" title={config.supported_currencies.join(", ")}>
                {config.supported_currencies.join(", ")}
              </div>
            )}
          </div>
        </td>
        <td className="align-top text-gray-300">
          {config.processing_fee_rate !== null || config.processing_fee_base !== null ? (
            <div className="text-sm tabular-nums">
              {config.processing_fee_rate !== null && <span>{config.processing_fee_rate}%</span>}
              {config.processing_fee_rate !== null && config.processing_fee_base !== null && " + "}
              {config.processing_fee_base !== null && config.processing_fee_currency && (
                <span>{formatCurrency(config.processing_fee_base, config.processing_fee_currency)}</span>
              )}
              {config.processing_fee_base !== null && !config.processing_fee_currency && (
                <span>{config.processing_fee_base}</span>
              )}
            </div>
          ) : (
            <span className="text-gray-500">None</span>
          )}
          {config.min_amount !== null && config.min_amount !== undefined && (
            <div className="mt-1 text-xs text-slate-400">
              Min:{" "}
              {config.min_amount_currency
                ? formatCurrency(config.min_amount, config.min_amount_currency)
                : config.min_amount}
            </div>
          )}
        </td>
        {/* Status + created */}
        <td className="align-top">
          <button
            type="button"
            role="switch"
            aria-checked={config.enabled}
            aria-label={`${config.enabled ? "Disable" : "Enable"} ${config.name}`}
            onClick={() => handleToggleEnabled(config)}
            className="flex items-center gap-2 cursor-pointer"
          >
            <span
              className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
                config.enabled ? "bg-green-600" : "bg-slate-600"
              }`}
            >
              <span
                className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                  config.enabled ? "translate-x-4" : "translate-x-0.5"
                }`}
              />
            </span>
            {config.enabled ? (
              <span className="flex items-center text-green-400">
                <CheckCircleIcon className="mr-1 h-5 w-5" />
                Enabled
              </span>
            ) : (
              <span className="flex items-center text-red-400">
                <XCircleIcon className="mr-1 h-5 w-5" />
                Disabled
              </span>
            )}
          </button>
          <div className="mt-0.5 text-xs text-slate-400">{formatDate(config.created)}</div>
        </td>
        <td className="text-right align-top">
          <div className="flex justify-end space-x-2">
            <Button size="sm" variant="secondary" onClick={() => handleEdit(config)} className="p-1">
              <PencilIcon className="h-4 w-4" />
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => handleDelete(config)}
              className="text-red-400 hover:text-red-300 p-1"
            >
              <TrashIcon className="h-4 w-4" />
            </Button>
          </div>
        </td>
      </tr>
    );
  };

  const renderEmptyState = () => (
    <div className="text-center py-8 text-slate-400">
      <CreditCardIcon className="h-12 w-12 mx-auto mb-4 opacity-50" />
      <p>No payment method configurations found</p>
    </div>
  );

  const calculateStats = (configs: AdminPaymentMethodConfigInfo[], totalItems: number) => {
    const stats = {
      total: totalItems,
      enabled: configs.filter((c) => c.enabled).length,
      bitcoin: configs.filter(
        (c) => c.payment_method === AdminPaymentMethod.LIGHTNING || c.payment_method === AdminPaymentMethod.ONCHAIN,
      ).length,
      fiat: configs.filter(
        (c) => c.payment_method !== AdminPaymentMethod.LIGHTNING && c.payment_method !== AdminPaymentMethod.ONCHAIN,
      ).length,
    };

    return (
      <StatsHeader
        title="Payment Methods"
        stats={[
          { label: "Total", value: stats.total },
          { label: "Enabled", value: stats.enabled, tone: "success" },
          { label: "Bitcoin", value: stats.bitcoin, tone: "warning" },
          { label: "Fiat", value: stats.fiat, tone: "accent" },
        ]}
        actions={
          <Button onClick={() => setShowCreateModal(true)}>
            <PlusIcon className="h-4 w-4 mr-2" />
            Add Payment Method
          </Button>
        }
      />
    );
  };

  return (
    <div className="space-y-6">
      <PaginatedTable
        apiCall={(params) => adminApi.getPaymentMethodConfigs(params)}
        renderHeader={renderHeader}
        renderRow={renderRow}
        renderEmptyState={renderEmptyState}
        calculateStats={calculateStats}
        itemsPerPage={20}
        errorAction="view payment methods"
        loadingMessage="Loading payment methods..."
        dependencies={[refreshTrigger]}
        minWidth="900px"
      />

      {/* Create Payment Method Modal */}
      <CreatePaymentMethodModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSuccess={refreshData}
      />

      {/* Edit Payment Method Modal */}
      {selectedConfig && (
        <EditPaymentMethodModal
          isOpen={showEditModal}
          onClose={() => {
            setShowEditModal(false);
            setSelectedConfig(null);
          }}
          config={selectedConfig}
          onSuccess={refreshData}
        />
      )}
    </div>
  );
}

// Secret fields by provider type - these are sanitized in API responses
const SECRET_FIELDS: Record<PaymentProviderType, string[]> = {
  [PaymentProviderType.LND]: ["macaroon_path"],
  [PaymentProviderType.BITVORA]: ["token", "webhook_secret"],
  [PaymentProviderType.REVOLUT]: ["token", "webhook_secret"],
  [PaymentProviderType.STRIPE]: ["secret_key", "webhook_secret"],
  [PaymentProviderType.PAYPAL]: ["client_secret"],
  [PaymentProviderType.ONCHAIN]: [],
  [PaymentProviderType.GATEWAY]: GATEWAY_SECRET_FIELDS,
};

// Maps secret field names to their "has_*" boolean indicator in sanitized config
const SECRET_FIELD_INDICATORS: Record<string, string> = {
  macaroon_path: "has_macaroon",
  token: "has_token",
  webhook_secret: "has_webhook_secret",
  secret_key: "has_secret_key",
  client_secret: "has_client_secret",
  api_key: "has_api_key",
};

// Provider Config Form Component
function ProviderConfigForm({
  providerType,
  config,
  onChange,
  isEditing = false,
  sanitizedConfig,
  modifiedFields,
  onFieldModified,
}: {
  providerType: PaymentProviderType;
  config: ProviderConfig | null;
  onChange: (config: ProviderConfig | null) => void;
  isEditing?: boolean;
  sanitizedConfig?: SanitizedProviderConfig | null;
  modifiedFields?: Set<string>;
  onFieldModified?: (field: string) => void;
}) {
  const uid = useId();
  const adminApi = useAdminApi();
  const getInitialConfig = (): ProviderConfig => {
    switch (providerType) {
      case PaymentProviderType.GATEWAY:
        return emptyGatewayConfig();
      case PaymentProviderType.LND:
        return { type: "lnd", url: "", cert_path: null };
      case PaymentProviderType.BITVORA:
        return { type: "bitvora" };
      case PaymentProviderType.REVOLUT:
        return { type: "revolut", url: "", api_version: null, public_key: null };
      case PaymentProviderType.STRIPE:
        return { type: "stripe", publishable_key: null };
      case PaymentProviderType.PAYPAL:
        return { type: "paypal", client_id: "", mode: "sandbox" };
      case PaymentProviderType.ONCHAIN:
        return {
          type: "onchain",
          url: "",
          cert_path: null,
          macaroon_path: null,
          address_type: "witness_pubkey_hash",
          account: null,
          min_confirmations: 1,
        };
    }
  };

  const currentConfig = config || getInitialConfig();
  const secretFields = SECRET_FIELDS[providerType] || [];

  const updateField = (field: string, value: string | null) => {
    // Track modified secret fields when editing
    if (isEditing && secretFields.includes(field) && onFieldModified) {
      onFieldModified(field);
    }
    onChange({ ...currentConfig, [field]: value || null } as ProviderConfig);
  };

  // Check if a secret field is set in the sanitized config (via boolean indicator)
  const isSecretSet = (field: string): boolean => {
    if (!sanitizedConfig) return false;
    const indicator = SECRET_FIELD_INDICATORS[field];
    if (!indicator) return false;
    return (sanitizedConfig as Record<string, unknown>)[indicator] === true;
  };

  // Helper to determine if a secret field should show placeholder
  const getSecretFieldProps = (field: string, currentValue: string | undefined) => {
    const isSecret = secretFields.includes(field);
    const isModified = modifiedFields?.has(field);

    if (isEditing && isSecret && !isModified) {
      // Show placeholder for unmodified secret fields when editing
      return {
        value: "",
        placeholder: isSecretSet(field) ? "••••••••" : "Not set",
      };
    }
    return {
      value: currentValue || "",
      placeholder: undefined,
    };
  };

  // Helper text for secret fields when editing
  const SecretFieldHint = ({ field }: { field: string }) => {
    if (!isEditing || !secretFields.includes(field)) return null;
    const isModified = modifiedFields?.has(field);
    return (
      <p className="text-xs text-gray-500 mt-1">
        {isModified ? "Will be updated" : "Leave empty to keep existing value"}
      </p>
    );
  };

  switch (providerType) {
    case PaymentProviderType.GATEWAY:
      return (
        <GatewayConfigForm
          config={currentConfig as GatewayProviderConfig}
          onChange={onChange}
          apiBase={adminApi.url}
          isEditing={isEditing}
          sanitizedConfig={sanitizedConfig?.type === "gateway" ? sanitizedConfig : null}
          modifiedFields={modifiedFields}
          onFieldModified={onFieldModified}
        />
      );

    case PaymentProviderType.LND: {
      const lndConfig = currentConfig as LndProviderConfig;
      return (
        <div className="space-y-4">
          <div>
            <label htmlFor={`${uid}-1`} className="block text-xs font-medium text-white mb-2">
              LND URL *
            </label>
            <input
              id={`${uid}-1`}
              type="text"
              value={lndConfig.url || ""}
              onChange={(e) => updateField("url", e.target.value)}
              className=""
              placeholder="https://localhost:8080"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor={`${uid}-2`} className="block text-xs font-medium text-white mb-2">
                Certificate Path
              </label>
              <input
                id={`${uid}-2`}
                type="text"
                value={lndConfig.cert_path || ""}
                onChange={(e) => updateField("cert_path", e.target.value)}
                className=""
                placeholder="/path/to/tls.cert"
              />
            </div>
            <div>
              <label htmlFor={`${uid}-3`} className="block text-xs font-medium text-white mb-2">
                Macaroon Path
              </label>
              <input
                id={`${uid}-3`}
                type="text"
                {...getSecretFieldProps("macaroon_path", lndConfig.macaroon_path)}
                onChange={(e) => updateField("macaroon_path", e.target.value)}
                className=""
              />
              <SecretFieldHint field="macaroon_path" />
            </div>
          </div>
        </div>
      );
    }

    case PaymentProviderType.BITVORA: {
      const bitvoraConfig = currentConfig as BitvoraProviderConfig;
      return (
        <div className="space-y-4">
          <div>
            <label htmlFor={`${uid}-4`} className="block text-xs font-medium text-white mb-2">
              API Token *
            </label>
            <input
              id={`${uid}-4`}
              type="password"
              {...getSecretFieldProps("token", bitvoraConfig.token)}
              onChange={(e) => updateField("token", e.target.value)}
              className=""
              required={!isEditing}
            />
            <SecretFieldHint field="token" />
          </div>
          <div>
            <label htmlFor={`${uid}-5`} className="block text-xs font-medium text-white mb-2">
              Webhook Secret
            </label>
            <input
              id={`${uid}-5`}
              type="password"
              {...getSecretFieldProps("webhook_secret", bitvoraConfig.webhook_secret)}
              onChange={(e) => updateField("webhook_secret", e.target.value)}
              className=""
            />
            <SecretFieldHint field="webhook_secret" />
          </div>
        </div>
      );
    }

    case PaymentProviderType.REVOLUT: {
      const revolutConfig = currentConfig as RevolutProviderConfig;
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor={`${uid}-6`} className="block text-xs font-medium text-white mb-2">
                API URL *
              </label>
              <input
                id={`${uid}-6`}
                type="text"
                value={revolutConfig.url || ""}
                onChange={(e) => updateField("url", e.target.value)}
                className=""
                placeholder="https://merchant.revolut.com"
                required
              />
            </div>
            <div>
              <label htmlFor={`${uid}-7`} className="block text-xs font-medium text-white mb-2">
                API Version
              </label>
              <input
                id={`${uid}-7`}
                type="text"
                value={revolutConfig.api_version || ""}
                onChange={(e) => updateField("api_version", e.target.value)}
                className=""
                placeholder="2024-09-01"
              />
            </div>
          </div>
          <div>
            <label htmlFor={`${uid}-8`} className="block text-xs font-medium text-white mb-2">
              API Token *
            </label>
            <input
              id={`${uid}-8`}
              type="password"
              {...getSecretFieldProps("token", revolutConfig.token)}
              onChange={(e) => updateField("token", e.target.value)}
              className=""
              required={!isEditing}
            />
            <SecretFieldHint field="token" />
          </div>
          <div>
            <label htmlFor={`${uid}-9`} className="block text-xs font-medium text-white mb-2">
              Public Key
            </label>
            <textarea
              id={`${uid}-9`}
              value={revolutConfig.public_key || ""}
              onChange={(e) => updateField("public_key", e.target.value)}
              className=""
              rows={3}
              placeholder="Public key for webhook verification"
            />
          </div>
          <div>
            <label htmlFor={`${uid}-10`} className="block text-xs font-medium text-white mb-2">
              Webhook Secret
            </label>
            <input
              id={`${uid}-10`}
              type="password"
              {...getSecretFieldProps("webhook_secret", revolutConfig.webhook_secret)}
              onChange={(e) => updateField("webhook_secret", e.target.value)}
              className=""
            />
            <SecretFieldHint field="webhook_secret" />
          </div>
        </div>
      );
    }

    case PaymentProviderType.STRIPE: {
      const stripeConfig = currentConfig as StripeProviderConfig;
      return (
        <div className="space-y-4">
          <div>
            <label htmlFor={`${uid}-11`} className="block text-xs font-medium text-white mb-2">
              Secret Key *
            </label>
            <input
              id={`${uid}-11`}
              type="password"
              {...getSecretFieldProps("secret_key", stripeConfig.secret_key)}
              onChange={(e) => updateField("secret_key", e.target.value)}
              className=""
              required={!isEditing}
            />
            <SecretFieldHint field="secret_key" />
          </div>
          <div>
            <label htmlFor={`${uid}-12`} className="block text-xs font-medium text-white mb-2">
              Publishable Key
            </label>
            <input
              id={`${uid}-12`}
              type="text"
              value={stripeConfig.publishable_key || ""}
              onChange={(e) => updateField("publishable_key", e.target.value)}
              className=""
              placeholder="pk_live_..."
            />
          </div>
          <div>
            <label htmlFor={`${uid}-13`} className="block text-xs font-medium text-white mb-2">
              Webhook Secret
            </label>
            <input
              id={`${uid}-13`}
              type="password"
              {...getSecretFieldProps("webhook_secret", stripeConfig.webhook_secret)}
              onChange={(e) => updateField("webhook_secret", e.target.value)}
              className=""
            />
            <SecretFieldHint field="webhook_secret" />
          </div>
        </div>
      );
    }

    case PaymentProviderType.PAYPAL: {
      const paypalConfig = currentConfig as PaypalProviderConfig;
      return (
        <div className="space-y-4">
          <div>
            <label htmlFor={`${uid}-14`} className="block text-xs font-medium text-white mb-2">
              Client ID *
            </label>
            <input
              id={`${uid}-14`}
              type="text"
              value={paypalConfig.client_id || ""}
              onChange={(e) => updateField("client_id", e.target.value)}
              className=""
              required
            />
          </div>
          <div>
            <label htmlFor={`${uid}-15`} className="block text-xs font-medium text-white mb-2">
              Client Secret *
            </label>
            <input
              id={`${uid}-15`}
              type="password"
              {...getSecretFieldProps("client_secret", paypalConfig.client_secret)}
              onChange={(e) => updateField("client_secret", e.target.value)}
              className=""
              required={!isEditing}
            />
            <SecretFieldHint field="client_secret" />
          </div>
          <div>
            <label htmlFor={`${uid}-16`} className="block text-xs font-medium text-white mb-2">
              Mode
            </label>
            <select
              id={`${uid}-16`}
              value={paypalConfig.mode || "sandbox"}
              onChange={(e) => updateField("mode", e.target.value)}
              className=""
            >
              <option value="sandbox">Sandbox</option>
              <option value="live">Live</option>
            </select>
          </div>
        </div>
      );
    }

    case PaymentProviderType.ONCHAIN: {
      const onchainConfig = currentConfig as OnChainProviderConfig;
      return (
        <div className="space-y-4">
          <div>
            <label htmlFor={`${uid}-17`} className="block text-xs font-medium text-white mb-2">
              LND URL *
            </label>
            <input
              id={`${uid}-17`}
              type="text"
              value={onchainConfig.url || ""}
              onChange={(e) => updateField("url", e.target.value)}
              className=""
              placeholder="https://localhost:10009"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor={`${uid}-18`} className="block text-xs font-medium text-white mb-2">
                Certificate Path *
              </label>
              <input
                id={`${uid}-18`}
                type="text"
                value={onchainConfig.cert_path || ""}
                onChange={(e) => updateField("cert_path", e.target.value)}
                className=""
                placeholder="/path/to/tls.cert"
                required={!isEditing}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-19`} className="block text-xs font-medium text-white mb-2">
                Macaroon Path *
              </label>
              <input
                id={`${uid}-19`}
                type="text"
                value={onchainConfig.macaroon_path || ""}
                onChange={(e) => updateField("macaroon_path", e.target.value)}
                className=""
                placeholder="/path/to/admin.macaroon"
                required={!isEditing}
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label htmlFor={`${uid}-20`} className="block text-xs font-medium text-white mb-2">
                Address Type
              </label>
              <select
                id={`${uid}-20`}
                value={onchainConfig.address_type || "witness_pubkey_hash"}
                onChange={(e) => onChange({ ...onchainConfig, address_type: e.target.value as OnChainAddressType })}
                className=""
              >
                <option value="witness_pubkey_hash">Segwit (p2wkh)</option>
                <option value="nested_pubkey_hash">Nested Segwit (np2wkh)</option>
                <option value="taproot_pubkey">Taproot (p2tr)</option>
              </select>
            </div>
            <div>
              <label htmlFor={`${uid}-21`} className="block text-xs font-medium text-white mb-2">
                Wallet Account
              </label>
              <input
                id={`${uid}-21`}
                type="text"
                value={onchainConfig.account || ""}
                onChange={(e) => updateField("account", e.target.value)}
                className=""
                placeholder="Default account"
              />
            </div>
            <div>
              <label htmlFor={`${uid}-22`} className="block text-xs font-medium text-white mb-2">
                Min Confirmations
              </label>
              <input
                id={`${uid}-22`}
                type="number"
                min="0"
                step="1"
                value={onchainConfig.min_confirmations ?? 1}
                onChange={(e) =>
                  onChange({
                    ...onchainConfig,
                    min_confirmations: e.target.value === "" ? null : parseInt(e.target.value, 10),
                  })
                }
                className=""
              />
              <p className="text-xs text-gray-500 mt-1">Confirmations before a deposit is settled</p>
            </div>
          </div>
        </div>
      );
    }

    default:
      return null;
  }
}

// Create Payment Method Modal Component
function CreatePaymentMethodModal({
  isOpen,
  onClose,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const uid = useId();
  const adminApi = useAdminApi();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [companies, setCompanies] = useState<AdminCompanyInfo[]>([]);
  const [loadingCompanies, setLoadingCompanies] = useState(true);
  const [formData, setFormData] = useState({
    name: "",
    company_id: 0,
    payment_method: AdminPaymentMethod.LIGHTNING,
    provider_type: PaymentProviderType.LND,
    enabled: true,
    processing_fee_rate: "",
    processing_fee_base: "",
    processing_fee_currency: "",
    supported_currencies: [] as string[],
    min_amount: "",
    min_amount_currency: "",
  });
  const [providerConfig, setProviderConfig] = useState<ProviderConfig | null>(null);

  // Load companies on mount
  useEffect(() => {
    const loadCompanies = async () => {
      try {
        const response = await adminApi.getCompanies({ limit: 100 });
        setCompanies(response.data);
        if (response.data.length > 0) {
          setFormData((prev) => ({ ...prev, company_id: response.data[0].id }));
        }
      } catch (error) {
        console.error("Failed to load companies:", error);
      } finally {
        setLoadingCompanies(false);
      }
    };
    if (isOpen) {
      loadCompanies();
    }
  }, [isOpen, adminApi]);

  // Update provider type when payment method changes
  const handlePaymentMethodChange = (method: AdminPaymentMethod) => {
    const availableProviders = getProviderTypesForMethod(method);
    setFormData({
      ...formData,
      payment_method: method,
      provider_type: availableProviders[0],
    });
    setProviderConfig(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.provider_type === PaymentProviderType.GATEWAY && formData.enabled && !(await confirmGatewayEnable())) {
      return;
    }
    setLoading(true);
    setError(null);

    try {
      // Convert base fee from human-readable to smallest units if currency is set
      const baseFee = parseRate(formData.processing_fee_base);
      const baseFeeInSmallestUnits =
        baseFee !== null && formData.processing_fee_currency
          ? toSmallestUnits(baseFee, formData.processing_fee_currency)
          : null;

      // Convert minimum amount from human-readable to smallest units if currency is set
      const minAmount = parseRate(formData.min_amount);
      const minAmountInSmallestUnits =
        minAmount !== null && formData.min_amount_currency
          ? toSmallestUnits(minAmount, formData.min_amount_currency)
          : null;

      const data = {
        name: formData.name,
        company_id: formData.company_id,
        payment_method: formData.payment_method,
        provider_type: formData.provider_type,
        enabled: formData.enabled,
        config:
          formData.provider_type === PaymentProviderType.GATEWAY
            ? gatewayConfigForSubmit((providerConfig as GatewayProviderConfig | null) ?? emptyGatewayConfig(), null)
            : providerConfig,
        processing_fee_rate: parseRate(formData.processing_fee_rate),
        processing_fee_base: baseFeeInSmallestUnits,
        processing_fee_currency: formData.processing_fee_currency || null,
        supported_currencies: formData.supported_currencies.length > 0 ? formData.supported_currencies : null,
        min_amount: minAmountInSmallestUnits,
        min_amount_currency: minAmountInSmallestUnits !== null ? formData.min_amount_currency : null,
      };

      await adminApi.createPaymentMethodConfig(data);
      onSuccess();
      onClose();
      // Reset form
      setFormData({
        name: "",
        company_id: companies[0]?.id || 0,
        payment_method: AdminPaymentMethod.LIGHTNING,
        provider_type: PaymentProviderType.LND,
        enabled: true,
        processing_fee_rate: "",
        processing_fee_base: "",
        processing_fee_currency: "",
        supported_currencies: [],
        min_amount: "",
        min_amount_currency: "",
      });
      setProviderConfig(null);
    } catch (err) {
      console.error("Failed to create payment method config:", err);
      setError(err instanceof Error ? err.message : "Failed to create payment method config");
    } finally {
      setLoading(false);
    }
  };

  const availableProviders = getProviderTypesForMethod(formData.payment_method);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Create Payment Method" size="lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="bg-red-900/20 border border-red-500/30 text-red-400 px-3 py-2 rounded text-sm">{error}</div>
        )}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor={`${uid}-1`} className="block text-xs font-medium text-white mb-2">
              Name *
            </label>
            <input
              id={`${uid}-1`}
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className=""
              placeholder="e.g., Production Lightning"
              required
            />
          </div>
          <div>
            <label htmlFor={`${uid}-2`} className="block text-xs font-medium text-white mb-2">
              Company *
            </label>
            <select
              id={`${uid}-2`}
              value={formData.company_id}
              onChange={(e) => setFormData({ ...formData, company_id: parseInt(e.target.value, 10) })}
              className=""
              required
              disabled={loadingCompanies}
            >
              {loadingCompanies ? (
                <option>Loading...</option>
              ) : (
                companies.map((company) => (
                  <option key={company.id} value={company.id}>
                    {company.name}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor={`${uid}-3`} className="block text-xs font-medium text-white mb-2">
              Payment Method *
            </label>
            <select
              id={`${uid}-3`}
              value={formData.payment_method}
              onChange={(e) => handlePaymentMethodChange(e.target.value as AdminPaymentMethod)}
              className=""
              required
            >
              {Object.values(AdminPaymentMethod)
                .filter((method) => method !== AdminPaymentMethod.CREDIT && method !== AdminPaymentMethod.FIXEDFLOAT)
                .map((method) => (
                  <option key={method} value={method}>
                    {getPaymentMethodName(method)}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-4`} className="block text-xs font-medium text-white mb-2">
              Provider Type *
            </label>
            <select
              id={`${uid}-4`}
              value={formData.provider_type}
              onChange={(e) => {
                setFormData({ ...formData, provider_type: e.target.value as PaymentProviderType });
                setProviderConfig(null);
              }}
              className=""
              required
            >
              {availableProviders.map((provider) => (
                <option key={provider} value={provider}>
                  {getProviderTypeName(provider)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="enabled"
            checked={formData.enabled}
            onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
            className="rounded"
          />
          <label htmlFor="enabled" className="text-sm text-white">
            Enabled
          </label>
        </div>
        {formData.provider_type === PaymentProviderType.GATEWAY && (
          <p className="text-xs text-amber-300">{GATEWAY_ENABLE_GUARD}</p>
        )}

        {/* Provider-specific config */}
        <div className="border-t border-slate-700 pt-4">
          <h3 className="text-sm font-medium text-white mb-4">Provider Configuration</h3>
          <ProviderConfigForm
            providerType={formData.provider_type}
            config={providerConfig}
            onChange={setProviderConfig}
          />
        </div>

        {/* Processing Fee */}
        <div className="border-t border-slate-700 pt-4">
          <h3 className="text-sm font-medium text-white mb-4">Processing Fee (Optional)</h3>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label htmlFor={`${uid}-5`} className="block text-xs font-medium text-white mb-2">
                Rate (%)
              </label>
              <input
                id={`${uid}-5`}
                type="number"
                step="0.01"
                min="0"
                value={formData.processing_fee_rate}
                onChange={(e) => setFormData({ ...formData, processing_fee_rate: e.target.value })}
                className=""
                placeholder="1.5"
              />
            </div>
            <div>
              <label htmlFor={`${uid}-6`} className="block text-xs font-medium text-white mb-2">
                Base Fee
                {formData.processing_fee_currency &&
                  ` (${formData.processing_fee_currency === "BTC" ? "sats" : formData.processing_fee_currency})`}
              </label>
              <input
                id={`${uid}-6`}
                type="number"
                step={formData.processing_fee_currency === "BTC" ? "1" : "0.01"}
                min="0"
                value={formData.processing_fee_base}
                onChange={(e) => setFormData({ ...formData, processing_fee_base: e.target.value })}
                className=""
                placeholder={formData.processing_fee_currency === "BTC" ? "1000" : "0.20"}
              />
              <p className="text-xs text-gray-500 mt-1">
                {formData.processing_fee_currency === "BTC" ? "e.g., 1000 for 1000 sats" : "e.g., 0.20 for €0.20"}
              </p>
            </div>
            <div>
              <label htmlFor={`${uid}-7`} className="block text-xs font-medium text-white mb-2">
                Currency
              </label>
              <select
                id={`${uid}-7`}
                value={formData.processing_fee_currency}
                onChange={(e) => setFormData({ ...formData, processing_fee_currency: e.target.value })}
                className=""
              >
                <option value="">Select currency</option>
                {CURRENCIES.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Supported Currencies */}
        <div className="border-t border-slate-700 pt-4">
          <h3 className="text-sm font-medium text-white mb-4">Supported Currencies (Optional)</h3>
          <p className="text-xs text-gray-400 mb-3">
            Select which currencies this payment method can accept. Leave empty for all currencies.
          </p>
          <div className="flex flex-wrap gap-2">
            {CURRENCIES.map((currency) => (
              <label key={currency} className="flex items-center gap-1.5 px-2 py-1 bg-slate-700 rounded cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.supported_currencies.includes(currency)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setFormData({ ...formData, supported_currencies: [...formData.supported_currencies, currency] });
                    } else {
                      setFormData({
                        ...formData,
                        supported_currencies: formData.supported_currencies.filter((c) => c !== currency),
                      });
                    }
                  }}
                  className="rounded"
                />
                <span className="text-sm text-white">{currency}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Minimum Amount */}
        <div className="border-t border-slate-700 pt-4">
          <h3 className="text-sm font-medium text-white mb-4">Minimum Amount (Optional)</h3>
          <p className="text-xs text-gray-400 mb-3">
            Reject payments whose gross total is below this amount for this method. Not applicable to Lightning.
          </p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor={`${uid}-8`} className="block text-xs font-medium text-white mb-2">
                Amount
                {formData.min_amount_currency &&
                  ` (${formData.min_amount_currency === "BTC" ? "sats" : formData.min_amount_currency})`}
              </label>
              <input
                id={`${uid}-8`}
                type="number"
                step={formData.min_amount_currency === "BTC" ? "1" : "0.01"}
                min="0"
                value={formData.min_amount}
                onChange={(e) => setFormData({ ...formData, min_amount: e.target.value })}
                className=""
                placeholder={formData.min_amount_currency === "BTC" ? "1000" : "1.00"}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-9`} className="block text-xs font-medium text-white mb-2">
                Currency
              </label>
              <select
                id={`${uid}-9`}
                value={formData.min_amount_currency}
                onChange={(e) => setFormData({ ...formData, min_amount_currency: e.target.value })}
                className=""
              >
                <option value="">Select currency</option>
                {CURRENCIES.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {error && (
          <div role="alert" className="bg-red-900/20 border border-red-500/30 text-red-400 px-3 py-2 rounded text-sm">
            {error}
          </div>
        )}
        <div className="flex justify-end space-x-3 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading || loadingCompanies}>
            {loading ? "Creating..." : "Create Payment Method"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// Edit Payment Method Modal Component
function EditPaymentMethodModal({
  isOpen,
  onClose,
  config,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  config: AdminPaymentMethodConfigInfo;
  onSuccess: () => void;
}) {
  const uid = useId();
  const adminApi = useAdminApi();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [companies, setCompanies] = useState<AdminCompanyInfo[]>([]);
  const [loadingCompanies, setLoadingCompanies] = useState(true);
  // Convert processing_fee_base from smallest units to human-readable for display
  const getInitialBaseFee = (): string => {
    if (config.processing_fee_base === null) return "";
    if (!config.processing_fee_currency) return config.processing_fee_base.toString();
    return fromSmallestUnits(config.processing_fee_base, config.processing_fee_currency).toString();
  };
  // Convert min_amount from smallest units to human-readable for display
  const getInitialMinAmount = (): string => {
    if (config.min_amount === null || config.min_amount === undefined) return "";
    if (!config.min_amount_currency) return config.min_amount.toString();
    return fromSmallestUnits(config.min_amount, config.min_amount_currency).toString();
  };

  const [formData, setFormData] = useState({
    name: config.name,
    company_id: config.company_id,
    payment_method: config.payment_method,
    provider_type: config.provider_type,
    enabled: config.enabled,
    processing_fee_rate: config.processing_fee_rate?.toString() || "",
    processing_fee_base: getInitialBaseFee(),
    processing_fee_currency: config.processing_fee_currency || "",
    supported_currencies: config.supported_currencies || [],
    min_amount: getInitialMinAmount(),
    min_amount_currency: config.min_amount_currency || "",
  });

  // Initialize provider config with non-secret fields from sanitized config
  const getInitialProviderConfig = (): ProviderConfig | null => {
    if (!config.config) return null;
    const sanitized = config.config;

    switch (sanitized.type) {
      case "gateway":
        return gatewayConfigFromSanitized(sanitized);
      case "lnd":
        return { type: "lnd", url: sanitized.url, cert_path: sanitized.cert_path };
      case "bitvora":
        return { type: "bitvora" };
      case "revolut":
        return {
          type: "revolut",
          url: sanitized.url,
          api_version: sanitized.api_version,
          public_key: sanitized.public_key,
        };
      case "stripe":
        return { type: "stripe", publishable_key: sanitized.publishable_key };
      case "paypal":
        return { type: "paypal", client_id: sanitized.client_id, mode: sanitized.mode };
      case "on_chain": {
        // Sanitized address_type is Debug-formatted (e.g. "TaprootPubkey"); map back to wire format
        const addressTypeMap: Record<string, OnChainAddressType> = {
          WitnessPubkeyHash: "witness_pubkey_hash",
          NestedPubkeyHash: "nested_pubkey_hash",
          TaprootPubkey: "taproot_pubkey",
        };
        return {
          type: "onchain",
          url: sanitized.url,
          cert_path: sanitized.cert_path,
          macaroon_path: sanitized.macaroon_path,
          address_type: addressTypeMap[sanitized.address_type] || "witness_pubkey_hash",
          account: sanitized.account ?? null,
          min_confirmations: sanitized.min_confirmations,
        };
      }
      default:
        return null;
    }
  };

  const [providerConfig, setProviderConfig] = useState<ProviderConfig | null>(getInitialProviderConfig);
  const [modifiedSecretFields, setModifiedSecretFields] = useState<Set<string>>(new Set());

  // Track when a secret field is modified
  const handleSecretFieldModified = (field: string) => {
    setModifiedSecretFields((prev) => new Set(prev).add(field));
  };

  // Load companies on mount
  useEffect(() => {
    const loadCompanies = async () => {
      try {
        const response = await adminApi.getCompanies({ limit: 100 });
        setCompanies(response.data);
      } catch (error) {
        console.error("Failed to load companies:", error);
      } finally {
        setLoadingCompanies(false);
      }
    };
    if (isOpen) {
      loadCompanies();
    }
  }, [isOpen, adminApi]);

  // Update provider type when payment method changes
  const handlePaymentMethodChange = (method: AdminPaymentMethod) => {
    const availableProviders = getProviderTypesForMethod(method);
    setFormData({
      ...formData,
      payment_method: method,
      provider_type: availableProviders[0],
    });
    setProviderConfig(null);
    setModifiedSecretFields(new Set()); // Reset modified fields when changing provider
  };

  // Strip unmodified secret fields from config before submitting
  const getConfigForSubmit = (): ProviderConfig | null => {
    if (!providerConfig) return null;
    if (providerConfig.type === "gateway") {
      return gatewayConfigForSubmit(providerConfig, modifiedSecretFields);
    }

    const secretFields = SECRET_FIELDS[formData.provider_type] || [];
    const result = { ...providerConfig };

    for (const field of secretFields) {
      if (!modifiedSecretFields.has(field)) {
        // Remove unmodified secret fields - API will preserve existing values
        delete (result as Record<string, unknown>)[field];
      }
    }

    return result as ProviderConfig;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      formData.provider_type === PaymentProviderType.GATEWAY &&
      formData.enabled &&
      !config.enabled &&
      !(await confirmGatewayEnable())
    ) {
      return;
    }
    setLoading(true);
    setError(null);

    try {
      // Convert base fee from human-readable to smallest units if currency is set
      const baseFee = parseRate(formData.processing_fee_base);
      const baseFeeInSmallestUnits =
        baseFee !== null && formData.processing_fee_currency
          ? toSmallestUnits(baseFee, formData.processing_fee_currency)
          : null;

      // Convert minimum amount from human-readable to smallest units if currency is set
      const minAmount = parseRate(formData.min_amount);
      const minAmountInSmallestUnits =
        minAmount !== null && formData.min_amount_currency
          ? toSmallestUnits(minAmount, formData.min_amount_currency)
          : null;

      const updates = {
        name: formData.name,
        company_id: formData.company_id,
        payment_method: formData.payment_method,
        provider_type: formData.provider_type,
        enabled: formData.enabled,
        config: getConfigForSubmit(),
        processing_fee_rate: parseRate(formData.processing_fee_rate),
        processing_fee_base: baseFeeInSmallestUnits,
        processing_fee_currency: formData.processing_fee_currency || null,
        supported_currencies: formData.supported_currencies.length > 0 ? formData.supported_currencies : null,
        min_amount: minAmountInSmallestUnits,
        min_amount_currency: minAmountInSmallestUnits !== null ? formData.min_amount_currency : null,
      };

      await adminApi.updatePaymentMethodConfig(config.id, updates);
      onSuccess();
      onClose();
    } catch (err) {
      console.error("Failed to update payment method config:", err);
      setError(err instanceof Error ? err.message : "Failed to update payment method config");
    } finally {
      setLoading(false);
    }
  };

  const availableProviders = getProviderTypesForMethod(formData.payment_method);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Edit Payment Method" size="lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="bg-red-900/20 border border-red-500/30 text-red-400 px-3 py-2 rounded text-sm">{error}</div>
        )}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor={`${uid}-1`} className="block text-xs font-medium text-white mb-2">
              Name *
            </label>
            <input
              id={`${uid}-1`}
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className=""
              required
            />
          </div>
          <div>
            <label htmlFor={`${uid}-2`} className="block text-xs font-medium text-white mb-2">
              Company *
            </label>
            <select
              id={`${uid}-2`}
              value={formData.company_id}
              onChange={(e) => setFormData({ ...formData, company_id: parseInt(e.target.value, 10) })}
              className=""
              required
              disabled={loadingCompanies}
            >
              {loadingCompanies ? (
                <option>Loading...</option>
              ) : (
                companies.map((company) => (
                  <option key={company.id} value={company.id}>
                    {company.name}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor={`${uid}-3`} className="block text-xs font-medium text-white mb-2">
              Payment Method *
            </label>
            <select
              id={`${uid}-3`}
              value={formData.payment_method}
              onChange={(e) => handlePaymentMethodChange(e.target.value as AdminPaymentMethod)}
              className=""
              required
            >
              {Object.values(AdminPaymentMethod)
                .filter((method) => method !== AdminPaymentMethod.CREDIT && method !== AdminPaymentMethod.FIXEDFLOAT)
                .map((method) => (
                  <option key={method} value={method}>
                    {getPaymentMethodName(method)}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-4`} className="block text-xs font-medium text-white mb-2">
              Provider Type *
            </label>
            <select
              id={`${uid}-4`}
              value={formData.provider_type}
              onChange={(e) => {
                setFormData({ ...formData, provider_type: e.target.value as PaymentProviderType });
                setProviderConfig(null);
              }}
              className=""
              required
            >
              {availableProviders.map((provider) => (
                <option key={provider} value={provider}>
                  {getProviderTypeName(provider)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="enabled-edit"
            checked={formData.enabled}
            onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
            className="rounded"
          />
          <label htmlFor="enabled-edit" className="text-sm text-white">
            Enabled
          </label>
        </div>
        {formData.provider_type === PaymentProviderType.GATEWAY && (
          <p className="text-xs text-amber-300">{GATEWAY_ENABLE_GUARD}</p>
        )}

        {/* Provider-specific config */}
        <div className="border-t border-slate-700 pt-4">
          <h3 className="text-sm font-medium text-white mb-4">Provider Configuration</h3>
          <ProviderConfigForm
            providerType={formData.provider_type}
            config={providerConfig}
            onChange={setProviderConfig}
            isEditing={true}
            sanitizedConfig={config.config}
            modifiedFields={modifiedSecretFields}
            onFieldModified={handleSecretFieldModified}
          />
        </div>

        {config.provider_type === PaymentProviderType.GATEWAY && (
          <div className="border-t border-slate-700 pt-4">
            <h3 className="text-sm font-medium text-white mb-4">Gateway Test and Status</h3>
            <GatewayPanel configId={config.id} />
          </div>
        )}

        {/* Processing Fee */}
        <div className="border-t border-slate-700 pt-4">
          <h3 className="text-sm font-medium text-white mb-4">Processing Fee (Optional)</h3>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label htmlFor={`${uid}-5`} className="block text-xs font-medium text-white mb-2">
                Rate (%)
              </label>
              <input
                id={`${uid}-5`}
                type="number"
                step="0.01"
                min="0"
                value={formData.processing_fee_rate}
                onChange={(e) => setFormData({ ...formData, processing_fee_rate: e.target.value })}
                className=""
                placeholder="1.5"
              />
            </div>
            <div>
              <label htmlFor={`${uid}-6`} className="block text-xs font-medium text-white mb-2">
                Base Fee
                {formData.processing_fee_currency &&
                  ` (${formData.processing_fee_currency === "BTC" ? "sats" : formData.processing_fee_currency})`}
              </label>
              <input
                id={`${uid}-6`}
                type="number"
                step={formData.processing_fee_currency === "BTC" ? "1" : "0.01"}
                min="0"
                value={formData.processing_fee_base}
                onChange={(e) => setFormData({ ...formData, processing_fee_base: e.target.value })}
                className=""
                placeholder={formData.processing_fee_currency === "BTC" ? "1000" : "0.20"}
              />
              <p className="text-xs text-gray-500 mt-1">
                {formData.processing_fee_currency === "BTC" ? "e.g., 1000 for 1000 sats" : "e.g., 0.20 for €0.20"}
              </p>
            </div>
            <div>
              <label htmlFor={`${uid}-7`} className="block text-xs font-medium text-white mb-2">
                Currency
              </label>
              <select
                id={`${uid}-7`}
                value={formData.processing_fee_currency}
                onChange={(e) => setFormData({ ...formData, processing_fee_currency: e.target.value })}
                className=""
              >
                <option value="">Select currency</option>
                {CURRENCIES.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Supported Currencies */}
        <div className="border-t border-slate-700 pt-4">
          <h3 className="text-sm font-medium text-white mb-4">Supported Currencies (Optional)</h3>
          <p className="text-xs text-gray-400 mb-3">
            Select which currencies this payment method can accept. Leave empty for all currencies.
          </p>
          <div className="flex flex-wrap gap-2">
            {CURRENCIES.map((currency) => (
              <label key={currency} className="flex items-center gap-1.5 px-2 py-1 bg-slate-700 rounded cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.supported_currencies.includes(currency)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setFormData({ ...formData, supported_currencies: [...formData.supported_currencies, currency] });
                    } else {
                      setFormData({
                        ...formData,
                        supported_currencies: formData.supported_currencies.filter((c) => c !== currency),
                      });
                    }
                  }}
                  className="rounded"
                />
                <span className="text-sm text-white">{currency}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Minimum Amount */}
        <div className="border-t border-slate-700 pt-4">
          <h3 className="text-sm font-medium text-white mb-4">Minimum Amount (Optional)</h3>
          <p className="text-xs text-gray-400 mb-3">
            Reject payments whose gross total is below this amount for this method. Not applicable to Lightning.
          </p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor={`${uid}-8`} className="block text-xs font-medium text-white mb-2">
                Amount
                {formData.min_amount_currency &&
                  ` (${formData.min_amount_currency === "BTC" ? "sats" : formData.min_amount_currency})`}
              </label>
              <input
                id={`${uid}-8`}
                type="number"
                step={formData.min_amount_currency === "BTC" ? "1" : "0.01"}
                min="0"
                value={formData.min_amount}
                onChange={(e) => setFormData({ ...formData, min_amount: e.target.value })}
                className=""
                placeholder={formData.min_amount_currency === "BTC" ? "1000" : "1.00"}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-9`} className="block text-xs font-medium text-white mb-2">
                Currency
              </label>
              <select
                id={`${uid}-9`}
                value={formData.min_amount_currency}
                onChange={(e) => setFormData({ ...formData, min_amount_currency: e.target.value })}
                className=""
              >
                <option value="">Select currency</option>
                {CURRENCIES.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {error && (
          <div role="alert" className="bg-red-900/20 border border-red-500/30 text-red-400 px-3 py-2 rounded text-sm">
            {error}
          </div>
        )}
        <div className="flex justify-end space-x-3 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading || loadingCompanies}>
            {loading ? "Updating..." : "Update Payment Method"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
