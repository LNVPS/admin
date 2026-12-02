import { PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useEffect, useId, useState } from "react";
import { useAdminApi } from "../hooks/useAdminApi";
import { useCachedRegions } from "../hooks/useCachedRegions";
import type { AdminApi, AdminCustomPricingInfo, CustomPricingIntervalType } from "../lib/api";
import { CpuArch, CpuFeature, CpuMfg } from "../lib/api";
import { Button } from "./Button";
import { Modal } from "./Modal";
import { CurrencySelect, MoneyAmountInput } from "./MoneyInput";
import { MultiSelect } from "./MultiSelect";

const CUSTOM_PRICING_INTERVALS: CustomPricingIntervalType[] = ["hour", "day", "month", "year"];

/** Finer unit given to rates priced per hour/day: 1/10,000 of a cent, enough for an hourly share of a monthly rate. */
const FINE_RATE_SCALE = 10_000;

/** Intervals shorter than a month need rates smaller than a cent. */
const isShortInterval = (type: CustomPricingIntervalType) => type === "hour" || type === "day";

interface PricingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  pricing?: AdminCustomPricingInfo | null;
}

interface DiskPricingFormData {
  kind: string;
  interface: string;
  cost: number;
  min_disk_size: string;
  max_disk_size: string;
}

interface FormData {
  name: string;
  enabled: boolean;
  region_id: string;
  currency: string;
  interval_amount: string;
  interval_type: CustomPricingIntervalType;
  /** Rates are in 1/rate_scale of the currency's smallest unit. */
  rate_scale: number;
  cpu_mfg: string;
  cpu_arch: string;
  cpu_features: string[];
  cpu_cost: number;
  memory_cost: number;
  ip4_cost: number;
  ip6_cost: number;
  min_cpu: string;
  max_cpu: string;
  min_memory: string;
  max_memory: string;
  min_ip4: string;
  max_ip4: string;
  min_ip6: string;
  max_ip6: string;
  disk_pricing: DiskPricingFormData[];
  cpu_limit: string;
  network_mbps: string;
  min_network_mbps: string;
  max_network_mbps: string;
  network_cost_per_gbps: number;
  transfer_gb: string;
  min_transfer_gb: string;
  max_transfer_gb: string;
  transfer_cost_per_tb: number;
  disk_iops_read: string;
  disk_iops_write: string;
  disk_mbps_read: string;
  disk_mbps_write: string;
}

const DEFAULT_DISK_PRICING: DiskPricingFormData[] = [
  { kind: "hdd", interface: "sata", cost: 0, min_disk_size: "10", max_disk_size: "10000" },
  { kind: "ssd", interface: "sata", cost: 0, min_disk_size: "10", max_disk_size: "4000" },
];

const getDefaultFormData = (): FormData => ({
  name: "",
  enabled: true,
  region_id: "",
  currency: "USD",
  interval_amount: "1",
  interval_type: "month",
  rate_scale: 1,
  cpu_mfg: "",
  cpu_arch: "",
  cpu_features: [],
  cpu_cost: 0,
  memory_cost: 0,
  ip4_cost: 0,
  ip6_cost: 0,
  min_cpu: "1",
  max_cpu: "64",
  min_memory: "1",
  max_memory: "128",
  min_ip4: "1",
  max_ip4: "1",
  min_ip6: "1",
  max_ip6: "1",
  disk_pricing: [...DEFAULT_DISK_PRICING],
  cpu_limit: "",
  network_mbps: "",
  min_network_mbps: "",
  max_network_mbps: "",
  network_cost_per_gbps: 0,
  transfer_gb: "",
  min_transfer_gb: "",
  max_transfer_gb: "",
  transfer_cost_per_tb: 0,
  disk_iops_read: "",
  disk_iops_write: "",
  disk_mbps_read: "",
  disk_mbps_write: "",
});

const getFormDataFromPricing = (pricing: AdminCustomPricingInfo): FormData => ({
  name: pricing.name,
  enabled: pricing.enabled,
  region_id: pricing.region_id.toString(),
  currency: pricing.currency,
  interval_amount: (pricing.interval_amount ?? 1).toString(),
  interval_type: pricing.interval_type ?? "month",
  rate_scale: pricing.rate_scale ?? 1,
  cpu_mfg: pricing.cpu_mfg || "",
  cpu_arch: pricing.cpu_arch || "",
  cpu_features: pricing.cpu_features || [],
  cpu_cost: pricing.cpu_cost,
  memory_cost: pricing.memory_cost,
  ip4_cost: pricing.ip4_cost,
  ip6_cost: pricing.ip6_cost,
  min_cpu: pricing.min_cpu.toString(),
  max_cpu: pricing.max_cpu.toString(),
  min_memory: Math.round(pricing.min_memory / (1024 * 1024 * 1024)).toString(),
  max_memory: Math.round(pricing.max_memory / (1024 * 1024 * 1024)).toString(),
  min_ip4: (pricing.min_ip4 ?? 1).toString(),
  max_ip4: (pricing.max_ip4 ?? 1).toString(),
  min_ip6: (pricing.min_ip6 ?? 1).toString(),
  max_ip6: (pricing.max_ip6 ?? 1).toString(),
  disk_pricing: pricing.disk_pricing.map((disk) => ({
    kind: disk.kind as string,
    interface: disk.interface as string,
    cost: disk.cost,
    min_disk_size: Math.round(disk.min_disk_size / (1024 * 1024 * 1024)).toString(),
    max_disk_size: Math.round(disk.max_disk_size / (1024 * 1024 * 1024)).toString(),
  })),
  cpu_limit: pricing.cpu_limit != null ? pricing.cpu_limit.toString() : "",
  network_mbps: pricing.network_mbps != null ? pricing.network_mbps.toString() : "",
  min_network_mbps: (pricing.min_network_mbps ?? 0).toString(),
  max_network_mbps: (pricing.max_network_mbps ?? 0).toString(),
  network_cost_per_gbps: pricing.network_cost_per_gbps ?? 0,
  transfer_gb: pricing.transfer_gb != null ? pricing.transfer_gb.toString() : "",
  min_transfer_gb: (pricing.min_transfer_gb ?? 0).toString(),
  max_transfer_gb: (pricing.max_transfer_gb ?? 0).toString(),
  transfer_cost_per_tb: pricing.transfer_cost_per_tb ?? 0,
  disk_iops_read: pricing.disk_iops_read != null ? pricing.disk_iops_read.toString() : "",
  disk_iops_write: pricing.disk_iops_write != null ? pricing.disk_iops_write.toString() : "",
  disk_mbps_read: pricing.disk_mbps_read != null ? pricing.disk_mbps_read.toString() : "",
  disk_mbps_write: pricing.disk_mbps_write != null ? pricing.disk_mbps_write.toString() : "",
});

const rangeBound = (value: string, planDefault: number | null): number =>
  value !== "" ? parseInt(value, 10) || 0 : (planDefault ?? 0);

export function PricingModal({ isOpen, onClose, onSuccess, pricing }: PricingModalProps) {
  const uid = useId();
  const adminApi = useAdminApi();
  const { data: regions = [] } = useCachedRegions();
  const [isSubmitting, setIsSubmitting] = useState(false);
  // The API refuses to change the interval or rate scale under VMs already on the model.
  const intervalLocked = !!pricing && pricing.template_count > 0;
  const [formData, setFormData] = useState<FormData>(getDefaultFormData);

  const isEditMode = !!pricing;

  // Reset form data when pricing prop changes or modal opens
  useEffect(() => {
    if (isOpen) {
      setFormData(pricing ? getFormDataFromPricing(pricing) : getDefaultFormData());
    }
  }, [pricing, isOpen]);

  /**
   * Change the billing interval. A shorter interval needs a finer rate unit, so
   * the scale is raised (never lowered) and every stored rate is multiplied by
   * the same factor, which leaves the numbers shown on screen unchanged.
   */
  const changeInterval = (interval_type: CustomPricingIntervalType) => {
    setFormData((prev) => {
      const rate_scale = isShortInterval(interval_type) ? Math.max(prev.rate_scale, FINE_RATE_SCALE) : prev.rate_scale;
      if (rate_scale === prev.rate_scale) return { ...prev, interval_type };
      const k = rate_scale / prev.rate_scale;
      const up = (n: number) => Math.round(n * k);
      return {
        ...prev,
        interval_type,
        rate_scale,
        cpu_cost: up(prev.cpu_cost),
        memory_cost: up(prev.memory_cost),
        ip4_cost: up(prev.ip4_cost),
        ip6_cost: up(prev.ip6_cost),
        transfer_cost_per_tb: up(prev.transfer_cost_per_tb),
        network_cost_per_gbps: up(prev.network_cost_per_gbps),
        disk_pricing: prev.disk_pricing.map((d) => ({ ...d, cost: up(d.cost) })),
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    try {
      const submitData: Parameters<AdminApi["createCustomPricing"]>[0] = {
        name: formData.name,
        enabled: formData.enabled,
        region_id: parseInt(formData.region_id, 10),
        currency: formData.currency,
        interval_amount: Math.max(1, parseInt(formData.interval_amount, 10) || 1),
        interval_type: formData.interval_type,
        rate_scale: formData.rate_scale,
        cpu_cost: formData.cpu_cost,
        memory_cost: formData.memory_cost,
        ip4_cost: formData.ip4_cost,
        ip6_cost: formData.ip6_cost,
        min_cpu: parseInt(formData.min_cpu, 10) || 0,
        max_cpu: parseInt(formData.max_cpu, 10) || 0,
        min_memory: (parseInt(formData.min_memory, 10) || 0) * 1024 * 1024 * 1024,
        max_memory: (parseInt(formData.max_memory, 10) || 0) * 1024 * 1024 * 1024,
        min_ip4: parseInt(formData.min_ip4, 10) || 0,
        max_ip4: parseInt(formData.max_ip4, 10) || 0,
        min_ip6: parseInt(formData.min_ip6, 10) || 0,
        max_ip6: parseInt(formData.max_ip6, 10) || 0,
        disk_pricing: formData.disk_pricing.map((disk) => ({
          kind: disk.kind,
          interface: disk.interface,
          cost: disk.cost,
          min_disk_size: (parseInt(disk.min_disk_size, 10) || 0) * 1024 * 1024 * 1024,
          max_disk_size: (parseInt(disk.max_disk_size, 10) || 0) * 1024 * 1024 * 1024,
        })),
      };

      if (formData.cpu_mfg) {
        submitData.cpu_mfg = formData.cpu_mfg;
      }
      if (formData.cpu_arch) {
        submitData.cpu_arch = formData.cpu_arch;
      }
      if (formData.cpu_features.length > 0) {
        submitData.cpu_features = formData.cpu_features;
      }

      submitData.cpu_limit = formData.cpu_limit !== "" ? parseFloat(formData.cpu_limit) : null;
      submitData.network_mbps = formData.network_mbps !== "" ? parseInt(formData.network_mbps, 10) : null;
      submitData.min_network_mbps = rangeBound(formData.min_network_mbps, submitData.network_mbps);
      submitData.max_network_mbps = rangeBound(formData.max_network_mbps, submitData.network_mbps);
      submitData.network_cost_per_gbps = formData.network_cost_per_gbps;
      submitData.transfer_gb = formData.transfer_gb !== "" ? parseInt(formData.transfer_gb, 10) : null;
      submitData.min_transfer_gb = rangeBound(formData.min_transfer_gb, submitData.transfer_gb);
      submitData.max_transfer_gb = rangeBound(formData.max_transfer_gb, submitData.transfer_gb);
      submitData.transfer_cost_per_tb = formData.transfer_cost_per_tb;
      submitData.disk_iops_read = formData.disk_iops_read !== "" ? parseInt(formData.disk_iops_read, 10) : null;
      submitData.disk_iops_write = formData.disk_iops_write !== "" ? parseInt(formData.disk_iops_write, 10) : null;
      submitData.disk_mbps_read = formData.disk_mbps_read !== "" ? parseFloat(formData.disk_mbps_read) : null;
      submitData.disk_mbps_write = formData.disk_mbps_write !== "" ? parseFloat(formData.disk_mbps_write) : null;

      if (isEditMode && pricing) {
        await adminApi.updateCustomPricing(pricing.id, submitData);
      } else {
        await adminApi.createCustomPricing(submitData);
      }

      onSuccess();
      onClose();
    } catch (error) {
      console.error(`Failed to ${isEditMode ? "update" : "create"} custom pricing:`, error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const updateDiskPricing = (index: number, field: string, value: string) => {
    const newDiskPricing = [...formData.disk_pricing];
    newDiskPricing[index] = { ...newDiskPricing[index], [field]: value };
    setFormData({ ...formData, disk_pricing: newDiskPricing });
  };

  const updateDiskCost = (index: number, cost: number) => {
    const newDiskPricing = [...formData.disk_pricing];
    newDiskPricing[index] = { ...newDiskPricing[index], cost };
    setFormData({ ...formData, disk_pricing: newDiskPricing });
  };

  const addDiskPricing = () => {
    setFormData({
      ...formData,
      disk_pricing: [
        ...formData.disk_pricing,
        { kind: "hdd", interface: "sata", cost: 0, min_disk_size: "10", max_disk_size: "10000" },
      ],
    });
  };

  const removeDiskPricing = (index: number) => {
    if (formData.disk_pricing.length <= 1) return;
    setFormData({
      ...formData,
      disk_pricing: formData.disk_pricing.filter((_, i) => i !== index),
    });
  };

  const title = isEditMode ? "Edit Custom Pricing Model" : "Create Custom Pricing Model";
  const submitText = isEditMode ? "Update Pricing Model" : "Create Pricing Model";
  const submittingText = isEditMode ? "Updating..." : "Creating...";

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size="2xl">
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Name & Region */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor={`${uid}-1`} className="block text-sm font-medium text-gray-300 mb-1">
              Name
            </label>
            <input
              id={`${uid}-1`}
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </div>
          <div>
            <label htmlFor={`${uid}-2`} className="block text-sm font-medium text-gray-300 mb-1">
              Region
            </label>
            <select
              id={`${uid}-2`}
              value={formData.region_id}
              onChange={(e) => setFormData({ ...formData, region_id: e.target.value })}
              required
            >
              <option value="">Select Region</option>
              {regions.map((region) => (
                <option key={region.id} value={region.id.toString()}>
                  {region.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Enabled checkbox */}
        <div>
          <label className="flex items-center">
            <input
              type="checkbox"
              checked={formData.enabled}
              onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
              className="mr-2 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
            />
            <span className="text-sm font-medium text-gray-300">Enabled (pricing model is available for use)</span>
          </label>
        </div>

        {/* Currency & billing interval */}
        <div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label htmlFor={`${uid}-3`} className="block text-sm font-medium text-gray-300 mb-1">
                Currency
              </label>
              <CurrencySelect
                id={`${uid}-3`}
                value={formData.currency}
                onChange={(currency) => setFormData({ ...formData, currency })}
                currencies={["USD", "EUR", "BTC"]}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-4`} className="block text-sm font-medium text-gray-300 mb-1">
                Bill every
              </label>
              <input
                id={`${uid}-4`}
                type="number"
                min={1}
                step={1}
                value={formData.interval_amount}
                onChange={(e) => setFormData({ ...formData, interval_amount: e.target.value })}
                disabled={intervalLocked}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-5`} className="block text-sm font-medium text-gray-300 mb-1">
                Interval
              </label>
              <select
                id={`${uid}-5`}
                value={formData.interval_type}
                onChange={(e) => changeInterval(e.target.value as CustomPricingIntervalType)}
                disabled={intervalLocked}
              >
                {CUSTOM_PRICING_INTERVALS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            Each price below is what one billing period costs. Hourly VMs are paid from account credit.
            {intervalLocked
              ? " The interval can't change while VMs use this model; copy it to a new model with the interval you want."
              : ""}
          </p>
        </div>

        {/* CPU constraints */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor={`${uid}-6`} className="block text-sm font-medium text-gray-300 mb-1">
              CPU Manufacturer
            </label>
            <select
              id={`${uid}-6`}
              value={formData.cpu_mfg}
              onChange={(e) => setFormData({ ...formData, cpu_mfg: e.target.value })}
            >
              <option value="">Any</option>
              {Object.values(CpuMfg).map((mfg) => (
                <option key={mfg} value={mfg}>
                  {mfg.charAt(0).toUpperCase() + mfg.slice(1)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-7`} className="block text-sm font-medium text-gray-300 mb-1">
              CPU Architecture
            </label>
            <select
              id={`${uid}-7`}
              value={formData.cpu_arch}
              onChange={(e) => setFormData({ ...formData, cpu_arch: e.target.value })}
            >
              <option value="">Any</option>
              {Object.values(CpuArch).map((arch) => (
                <option key={arch} value={arch}>
                  {arch}
                </option>
              ))}
            </select>
          </div>
          <div>
            <span id={`${uid}-8`} className="block text-sm font-medium text-gray-300 mb-1">
              CPU Features
            </span>
            <MultiSelect
              labelId={`${uid}-8`}
              options={Object.values(CpuFeature)}
              selected={formData.cpu_features}
              onChange={(features) => setFormData({ ...formData, cpu_features: features })}
              placeholder="Any"
            />
          </div>
        </div>

        {/* Resource costs */}
        <div>
          <p className="text-xs text-gray-400 mb-2">
            All prices are per billing period ({formData.interval_amount || 1} {formData.interval_type})
          </p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label htmlFor={`${uid}-9`} className="block text-sm font-medium text-gray-300 mb-1">
                CPU ({formData.currency === "BTC" ? "sats" : formData.currency}/core)
              </label>
              <MoneyAmountInput
                id={`${uid}-9`}
                value={formData.cpu_cost}
                currency={formData.currency}
                scale={formData.rate_scale}
                onChange={(cpu_cost) => setFormData({ ...formData, cpu_cost })}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-10`} className="block text-sm font-medium text-gray-300 mb-1">
                Memory ({formData.currency === "BTC" ? "sats" : formData.currency}/GB)
              </label>
              <MoneyAmountInput
                id={`${uid}-10`}
                value={formData.memory_cost}
                currency={formData.currency}
                scale={formData.rate_scale}
                onChange={(memory_cost) => setFormData({ ...formData, memory_cost })}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-11`} className="block text-sm font-medium text-gray-300 mb-1">
                IPv4 ({formData.currency === "BTC" ? "sats" : formData.currency}/IP)
              </label>
              <MoneyAmountInput
                id={`${uid}-11`}
                value={formData.ip4_cost}
                currency={formData.currency}
                scale={formData.rate_scale}
                onChange={(ip4_cost) => setFormData({ ...formData, ip4_cost })}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-12`} className="block text-sm font-medium text-gray-300 mb-1">
                IPv6 ({formData.currency === "BTC" ? "sats" : formData.currency}/IP)
              </label>
              <MoneyAmountInput
                id={`${uid}-12`}
                value={formData.ip6_cost}
                currency={formData.currency}
                scale={formData.rate_scale}
                onChange={(ip6_cost) => setFormData({ ...formData, ip6_cost })}
              />
            </div>
          </div>
        </div>

        {/* Resource limits */}
        <div>
          <h4 className="text-lg font-medium text-white mb-3">Resource Limits</h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label htmlFor={`${uid}-13`} className="block text-sm font-medium text-gray-300 mb-1">
                Min CPU Cores
              </label>
              <input
                id={`${uid}-13`}
                type="number"
                max="999"
                value={formData.min_cpu}
                onChange={(e) => setFormData({ ...formData, min_cpu: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-14`} className="block text-sm font-medium text-gray-300 mb-1">
                Max CPU Cores
              </label>
              <input
                id={`${uid}-14`}
                type="number"
                max="999"
                value={formData.max_cpu}
                onChange={(e) => setFormData({ ...formData, max_cpu: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-15`} className="block text-sm font-medium text-gray-300 mb-1">
                Min Memory (GB)
              </label>
              <input
                id={`${uid}-15`}
                type="number"
                max="9999"
                value={formData.min_memory}
                onChange={(e) => setFormData({ ...formData, min_memory: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-16`} className="block text-sm font-medium text-gray-300 mb-1">
                Max Memory (GB)
              </label>
              <input
                id={`${uid}-16`}
                type="number"
                max="9999"
                value={formData.max_memory}
                onChange={(e) => setFormData({ ...formData, max_memory: e.target.value })}
              />
            </div>
          </div>
          <p className="mt-3 mb-1 text-xs text-gray-400">
            Address counts a customer can order on this plan. Cost is count × the per-IP price above.
          </p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label htmlFor={`${uid}-17`} className="block text-sm font-medium text-gray-300 mb-1">
                Min IPv4
              </label>
              <input
                id={`${uid}-17`}
                type="number"
                min="0"
                max="32"
                value={formData.min_ip4}
                onChange={(e) => setFormData({ ...formData, min_ip4: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-18`} className="block text-sm font-medium text-gray-300 mb-1">
                Max IPv4
              </label>
              <input
                id={`${uid}-18`}
                type="number"
                min="0"
                max="32"
                value={formData.max_ip4}
                onChange={(e) => setFormData({ ...formData, max_ip4: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-19`} className="block text-sm font-medium text-gray-300 mb-1">
                Min IPv6
              </label>
              <input
                id={`${uid}-19`}
                type="number"
                min="0"
                max="32"
                value={formData.min_ip6}
                onChange={(e) => setFormData({ ...formData, min_ip6: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-20`} className="block text-sm font-medium text-gray-300 mb-1">
                Max IPv6
              </label>
              <input
                id={`${uid}-20`}
                type="number"
                min="0"
                max="32"
                value={formData.max_ip6}
                onChange={(e) => setFormData({ ...formData, max_ip6: e.target.value })}
              />
            </div>
          </div>
        </div>

        <div>
          <h4 className="text-lg font-medium text-white mb-1">Bandwidth</h4>
          <p className="text-xs text-gray-400 mb-3">
            The default is what an order gets when the customer doesn't choose. Customers can pick anything in the min
            to max range, billed on the whole amount. Leave the default blank for unmetered transfer or an uncapped
            port; nothing is sold then. Blank min or max means the default.
          </p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
            <div>
              <label htmlFor={`${uid}-21`} className="block text-sm font-medium text-gray-300 mb-1">
                Monthly Transfer (GB out)
              </label>
              <input
                id={`${uid}-21`}
                type="number"
                min="0"
                step="1"
                value={formData.transfer_gb}
                onChange={(e) => setFormData({ ...formData, transfer_gb: e.target.value })}
                placeholder="Unmetered"
              />
            </div>
            <div>
              <label htmlFor={`${uid}-22`} className="block text-sm font-medium text-gray-300 mb-1">
                Min Transfer (GB)
              </label>
              <input
                id={`${uid}-22`}
                type="number"
                min="0"
                step="1"
                value={formData.min_transfer_gb}
                onChange={(e) => setFormData({ ...formData, min_transfer_gb: e.target.value })}
                placeholder={formData.transfer_gb || "Default"}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-23`} className="block text-sm font-medium text-gray-300 mb-1">
                Max Transfer (GB)
              </label>
              <input
                id={`${uid}-23`}
                type="number"
                min="0"
                step="1"
                value={formData.max_transfer_gb}
                onChange={(e) => setFormData({ ...formData, max_transfer_gb: e.target.value })}
                placeholder={formData.transfer_gb || "Default"}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-24`} className="block text-sm font-medium text-gray-300 mb-1">
                Transfer ({formData.currency === "BTC" ? "sats" : formData.currency}/TB)
              </label>
              <MoneyAmountInput
                id={`${uid}-24`}
                value={formData.transfer_cost_per_tb}
                currency={formData.currency}
                scale={formData.rate_scale}
                onChange={(transfer_cost_per_tb) => setFormData({ ...formData, transfer_cost_per_tb })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label htmlFor={`${uid}-25`} className="block text-sm font-medium text-gray-300 mb-1">
                Network Speed (Mbit/s)
              </label>
              <input
                id={`${uid}-25`}
                type="number"
                min="0"
                value={formData.network_mbps}
                onChange={(e) => setFormData({ ...formData, network_mbps: e.target.value })}
                placeholder="Uncapped"
              />
            </div>
            <div>
              <label htmlFor={`${uid}-26`} className="block text-sm font-medium text-gray-300 mb-1">
                Min Speed (Mbit/s)
              </label>
              <input
                id={`${uid}-26`}
                type="number"
                min="0"
                value={formData.min_network_mbps}
                onChange={(e) => setFormData({ ...formData, min_network_mbps: e.target.value })}
                placeholder={formData.network_mbps || "Default"}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-27`} className="block text-sm font-medium text-gray-300 mb-1">
                Max Speed (Mbit/s)
              </label>
              <input
                id={`${uid}-27`}
                type="number"
                min="0"
                value={formData.max_network_mbps}
                onChange={(e) => setFormData({ ...formData, max_network_mbps: e.target.value })}
                placeholder={formData.network_mbps || "Default"}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-28`} className="block text-sm font-medium text-gray-300 mb-1">
                Speed ({formData.currency === "BTC" ? "sats" : formData.currency}/Gbit/s)
              </label>
              <MoneyAmountInput
                id={`${uid}-28`}
                value={formData.network_cost_per_gbps}
                currency={formData.currency}
                scale={formData.rate_scale}
                onChange={(network_cost_per_gbps) => setFormData({ ...formData, network_cost_per_gbps })}
              />
            </div>
          </div>
        </div>

        {/* VM resource throttle limits */}
        <div>
          <h4 className="text-lg font-medium text-white mb-1">VM Resource Limits</h4>
          <p className="text-xs text-gray-400 mb-3">Leave blank for uncapped</p>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
            <div>
              <label htmlFor={`${uid}-29`} className="block text-sm font-medium text-gray-300 mb-1">
                CPU Limit (e.g. 0.5 = 50%)
              </label>
              <input
                id={`${uid}-29`}
                type="number"
                min="0"
                max="1"
                step="0.01"
                value={formData.cpu_limit}
                onChange={(e) => setFormData({ ...formData, cpu_limit: e.target.value })}
                placeholder="Uncapped"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label htmlFor={`${uid}-30`} className="block text-sm font-medium text-gray-300 mb-1">
                Disk Read IOPS
              </label>
              <input
                id={`${uid}-30`}
                type="number"
                min="0"
                value={formData.disk_iops_read}
                onChange={(e) => setFormData({ ...formData, disk_iops_read: e.target.value })}
                placeholder="Uncapped"
              />
            </div>
            <div>
              <label htmlFor={`${uid}-31`} className="block text-sm font-medium text-gray-300 mb-1">
                Disk Write IOPS
              </label>
              <input
                id={`${uid}-31`}
                type="number"
                min="0"
                value={formData.disk_iops_write}
                onChange={(e) => setFormData({ ...formData, disk_iops_write: e.target.value })}
                placeholder="Uncapped"
              />
            </div>
            <div>
              <label htmlFor={`${uid}-32`} className="block text-sm font-medium text-gray-300 mb-1">
                Disk Read MB/s
              </label>
              <input
                id={`${uid}-32`}
                type="number"
                min="0"
                value={formData.disk_mbps_read}
                onChange={(e) => setFormData({ ...formData, disk_mbps_read: e.target.value })}
                placeholder="Uncapped"
              />
            </div>
            <div>
              <label htmlFor={`${uid}-33`} className="block text-sm font-medium text-gray-300 mb-1">
                Disk Write MB/s
              </label>
              <input
                id={`${uid}-33`}
                type="number"
                min="0"
                value={formData.disk_mbps_write}
                onChange={(e) => setFormData({ ...formData, disk_mbps_write: e.target.value })}
                placeholder="Uncapped"
              />
            </div>
          </div>
        </div>

        {/* Disk pricing */}
        <div>
          <div className="flex justify-between items-center mb-3">
            <h4 className="text-lg font-medium text-white">Disk Pricing</h4>
            <Button
              type="button"
              variant="secondary"
              onClick={addDiskPricing}
              className="flex items-center gap-2 text-sm px-3 py-1"
            >
              <PlusIcon className="h-4 w-4" />
              Add Row
            </Button>
          </div>
          <div className="space-y-3">
            {formData.disk_pricing.map((disk, index) => (
              <div
                key={`${disk.kind}-${disk.interface}-${index}`}
                className="grid grid-cols-2 md:grid-cols-6 gap-3 p-3 bg-slate-700 rounded-md"
              >
                <div>
                  <label htmlFor={`${uid}-34`} className="block text-sm font-medium text-gray-300 mb-1">
                    Type
                  </label>
                  <select
                    id={`${uid}-34`}
                    value={disk.kind}
                    onChange={(e) => updateDiskPricing(index, "kind", e.target.value)}
                    className="w-full px-2 py-1 bg-slate-600 border border-slate-500 rounded text-white text-sm"
                  >
                    <option value="hdd">HDD</option>
                    <option value="ssd">SSD</option>
                  </select>
                </div>
                <div>
                  <label htmlFor={`${uid}-35`} className="block text-sm font-medium text-gray-300 mb-1">
                    Interface
                  </label>
                  <select
                    id={`${uid}-35`}
                    value={disk.interface}
                    onChange={(e) => updateDiskPricing(index, "interface", e.target.value)}
                    className="w-full px-2 py-1 bg-slate-600 border border-slate-500 rounded text-white text-sm"
                  >
                    <option value="sata">SATA</option>
                    <option value="scsi">SCSI</option>
                    <option value="pcie">PCIe</option>
                  </select>
                </div>
                <div>
                  <label htmlFor={`${uid}-36`} className="block text-sm font-medium text-gray-300 mb-1">
                    {formData.currency === "BTC" ? "sats" : formData.currency}/GB
                  </label>
                  <MoneyAmountInput
                    id={`${uid}-36`}
                    value={disk.cost}
                    currency={formData.currency}
                    scale={formData.rate_scale}
                    onChange={(cost) => updateDiskCost(index, cost)}
                    className="w-full px-2 py-1 bg-slate-600 border border-slate-500 rounded text-white text-sm"
                  />
                </div>
                <div>
                  <label htmlFor={`${uid}-37`} className="block text-sm font-medium text-gray-300 mb-1">
                    Min (GB)
                  </label>
                  <input
                    id={`${uid}-37`}
                    type="number"
                    value={disk.min_disk_size}
                    onChange={(e) => updateDiskPricing(index, "min_disk_size", e.target.value)}
                    className="w-full px-2 py-1 bg-slate-600 border border-slate-500 rounded text-white text-sm"
                  />
                </div>
                <div>
                  <label htmlFor={`${uid}-38`} className="block text-sm font-medium text-gray-300 mb-1">
                    Max (GB)
                  </label>
                  <input
                    id={`${uid}-38`}
                    type="number"
                    value={disk.max_disk_size}
                    onChange={(e) => updateDiskPricing(index, "max_disk_size", e.target.value)}
                    className="w-full px-2 py-1 bg-slate-600 border border-slate-500 rounded text-white text-sm"
                  />
                </div>
                <div className="flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => removeDiskPricing(index)}
                    className="p-2 text-red-400 hover:text-red-300 rounded disabled:text-gray-600 disabled:cursor-not-allowed"
                    title="Remove disk pricing row"
                    disabled={formData.disk_pricing.length <= 1}
                  >
                    <XMarkIcon className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? submittingText : submitText}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
