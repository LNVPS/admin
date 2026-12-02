import { PencilIcon, PlusIcon, ServerIcon, TrashIcon } from "@heroicons/react/24/outline";
import { useEffect, useId, useState } from "react";
import { Button } from "../components/Button";
import { IntervalInput } from "../components/IntervalInput";
import { Modal } from "../components/Modal";
import { MoneyInput } from "../components/MoneyInput";
import { MultiSelect } from "../components/MultiSelect";
import { PaginatedTable } from "../components/PaginatedTable";
import { StatsHeader } from "../components/StatsHeader";
import { StatusBadge } from "../components/StatusBadge";
import { useAdminApi } from "../hooks/useAdminApi";
import {
  type AdminApi,
  type AdminCostPlanInfo,
  type AdminRegionInfo,
  type AdminVmTemplateInfo,
  CpuArch,
  CpuFeature,
  CpuMfg,
  DiskInterface,
  DiskType,
} from "../lib/api";
import { confirmDialog } from "../services/confirmService";
import { toastService } from "../services/toastService";
import { formatCurrency } from "../utils/currency";
import { formatBytes } from "../utils/formatBytes";

export function VmTemplatesPage() {
  const adminApi = useAdminApi();
  const [showModal, setShowModal] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<AdminVmTemplateInfo | null>(null);
  const [regions, setRegions] = useState<AdminRegionInfo[]>([]);
  const [costPlans, setCostPlans] = useState<AdminCostPlanInfo[]>([]);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  useEffect(() => {
    const loadData = async () => {
      try {
        const [regionsResponse, costPlansResponse] = await Promise.all([
          adminApi.getRegions({ limit: 100 }),
          adminApi.getCostPlans({ limit: 100 }),
        ]);
        setRegions(regionsResponse.data);
        setCostPlans(costPlansResponse.data);
      } catch (error) {
        console.error("Failed to load data:", error);
      }
    };
    loadData();
  }, [adminApi]);

  const refreshData = () => {
    setRefreshTrigger((prev) => prev + 1);
  };

  const handleEdit = (template: AdminVmTemplateInfo) => {
    setSelectedTemplate(template);
    setShowModal(true);
  };

  const handleCreate = () => {
    setSelectedTemplate(null);
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setSelectedTemplate(null);
  };

  const handleDelete = async (template: AdminVmTemplateInfo) => {
    if (template.active_vm_count > 0) {
      toastService.error("Cannot delete template", `"${template.name}" has ${template.active_vm_count} active VMs.`);
      return;
    }
    if (
      await confirmDialog({
        title: "Delete Template",
        message: `Are you sure you want to delete the template "${template.name}"?`,
      })
    ) {
      try {
        await adminApi.deleteVmTemplate(template.id);
        refreshData();
      } catch (error) {
        console.error("Failed to delete template:", error);
      }
    }
  };

  const renderHeader = () => (
    <>
      <th className="w-12">ID</th>
      <th>Template &amp; Cost</th>
      <th>Specs</th>
      <th>Resource Limits</th>
      <th>Deployment</th>
      <th>Status &amp; Dates</th>
      <th className="text-right">Actions</th>
    </>
  );

  const renderRow = (template: AdminVmTemplateInfo, index: number) => {
    const costPlan = costPlans.find((p) => p.id === template.cost_plan_id);
    const hasConstraints =
      (template.cpu_mfg && template.cpu_mfg !== "unknown") ||
      (template.cpu_arch && template.cpu_arch !== "unknown") ||
      (template.cpu_features && template.cpu_features.length > 0);
    const constraintText = [
      template.cpu_mfg && template.cpu_mfg !== "unknown" ? template.cpu_mfg : null,
      template.cpu_arch && template.cpu_arch !== "unknown" ? template.cpu_arch : null,
    ]
      .filter(Boolean)
      .join(" / ");
    return (
      <tr key={template.id || index}>
        <td className="whitespace-nowrap align-top font-mono text-white">{template.id}</td>
        {/* Template name + cost plan */}
        <td className="align-top text-gray-300">
          <div className="min-w-0 max-w-[18rem]">
            <div className="truncate font-medium text-white" title={template.name}>
              {template.name}
            </div>
            {costPlan ? (
              <>
                <div className="mt-0.5 text-xs text-slate-300">
                  {formatCurrency(costPlan.amount, costPlan.currency)}/
                  {costPlan.interval_amount === 1
                    ? costPlan.interval_type
                    : `${costPlan.interval_amount} ${costPlan.interval_type}s`}
                </div>
                <div className="truncate text-xs text-slate-400" title={costPlan.name}>
                  {costPlan.name}
                </div>
              </>
            ) : (
              <div className="mt-0.5 text-xs text-slate-500">No cost plan</div>
            )}
          </div>
        </td>
        {/* Specs: resources + storage + constraints */}
        <td className="align-top text-gray-300">
          <div className="min-w-0 max-w-[16rem] space-y-0.5">
            <div className="font-mono text-xs text-slate-200">
              {template.cpu}C · {formatBytes(template.memory)} RAM
            </div>
            <div className="font-mono text-xs text-slate-300">
              {formatBytes(template.disk_size)}{" "}
              <span className="uppercase text-slate-500">
                {template.disk_type} · {template.disk_interface}
              </span>
            </div>
            {((template.ip4_count ?? 1) !== 1 || (template.ip6_count ?? 1) !== 1) && (
              <div className="font-mono text-xs text-slate-300">
                {template.ip4_count ?? 1}× IPv4 · {template.ip6_count ?? 1}× IPv6
              </div>
            )}
            {hasConstraints && (
              <>
                {constraintText && (
                  <div className="truncate text-xs text-slate-400" title={constraintText}>
                    {constraintText}
                  </div>
                )}
                {template.cpu_features && template.cpu_features.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {template.cpu_features.slice(0, 3).map((feature, idx) => (
                      <span
                        key={feature || idx}
                        className="max-w-[8rem] truncate text-xs bg-gray-700 text-gray-300 px-1 py-0.5 rounded"
                        title={feature}
                      >
                        {feature}
                      </span>
                    ))}
                    {template.cpu_features.length > 3 && (
                      <span className="text-xs text-gray-500">+{template.cpu_features.length - 3} more</span>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </td>
        {/* Resource limits */}
        <td className="align-top text-gray-300">
          {template.disk_iops_read != null ||
          template.disk_iops_write != null ||
          template.disk_mbps_read != null ||
          template.disk_mbps_write != null ||
          template.network_mbps != null ||
          template.transfer_gb != null ||
          template.cpu_limit != null ? (
            <div className="space-y-0.5 text-xs">
              {template.cpu_limit != null && <div>CPU: {template.cpu_limit * 100}%</div>}
              {template.network_mbps != null && <div>Net: {template.network_mbps} Mbps</div>}
              {template.transfer_gb != null && <div>Transfer: {template.transfer_gb} GB/mo out</div>}
              {(template.disk_iops_read != null || template.disk_iops_write != null) && (
                <div>
                  IOPS: {template.disk_iops_read ?? "∞"}r / {template.disk_iops_write ?? "∞"}w
                </div>
              )}
              {(template.disk_mbps_read != null || template.disk_mbps_write != null) && (
                <div>
                  MB/s: {template.disk_mbps_read ?? "∞"}r / {template.disk_mbps_write ?? "∞"}w
                </div>
              )}
            </div>
          ) : (
            <span className="text-gray-500">—</span>
          )}
        </td>
        {/* Deployment: region + active VMs */}
        <td className="align-top text-gray-300">
          <div className="min-w-0 max-w-[12rem]">
            <div className="truncate text-white" title={template.region_name || `Region ${template.region_id}`}>
              {template.region_name || `Region ${template.region_id}`}
            </div>
            <div className="mt-0.5 flex items-center text-xs text-slate-400">
              <ServerIcon className="h-3.5 w-3.5 mr-1 text-gray-400" />
              <span className="font-medium">{template.active_vm_count}</span>
              <span className="ml-1">active VMs</span>
            </div>
          </div>
        </td>
        {/* Status + dates */}
        <td className="align-top">
          <div className="flex flex-wrap gap-1">
            <StatusBadge status={template.enabled ? "enabled" : "disabled"} />
            {template.expires && new Date(template.expires) < new Date() && <StatusBadge status="expired" />}
          </div>
          <div className="mt-1 text-xs text-slate-400">Created {new Date(template.created).toLocaleDateString()}</div>
          {template.expires && (
            <div className="text-xs text-slate-500">Expires {new Date(template.expires).toLocaleDateString()}</div>
          )}
        </td>
        <td className="text-right align-top">
          <div className="flex justify-end space-x-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => handleEdit(template)}
              className="p-1 text-blue-400 hover:text-blue-300"
            >
              <PencilIcon className="h-4 w-4" />
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => handleDelete(template)}
              className="p-1 text-red-400 hover:text-red-300"
              disabled={template.active_vm_count > 0}
              title={template.active_vm_count > 0 ? "Cannot delete template with active VMs" : "Delete template"}
            >
              <TrashIcon className="h-4 w-4" />
            </Button>
          </div>
        </td>
      </tr>
    );
  };

  const calculateStats = (templates: AdminVmTemplateInfo[], totalItems: number) => {
    const stats = {
      total: totalItems,
      enabled: templates.filter((t) => t.enabled).length,
      disabled: templates.filter((t) => !t.enabled).length,
      expired: templates.filter((t) => t.expires && new Date(t.expires) < new Date()).length,
      totalActiveVMs: templates.reduce((sum, t) => sum + t.active_vm_count, 0),
    };

    return (
      <StatsHeader
        title="VM Templates"
        stats={[
          { label: "Total", value: stats.total },
          { label: "Enabled", value: stats.enabled, tone: "success" },
          { label: "Disabled", value: stats.disabled, tone: "danger" },
          { label: "Expired", value: stats.expired, tone: "orange" },
          { label: "Active VMs", value: stats.totalActiveVMs, tone: "purple" },
        ]}
        actions={
          <Button onClick={handleCreate}>
            <PlusIcon className="h-4 w-4 mr-2" />
            Add Template
          </Button>
        }
      />
    );
  };

  return (
    <>
      <PaginatedTable
        apiCall={async (params) => {
          const result = await adminApi.getVmTemplates(params);
          result.data.sort((a, b) => b.id - a.id);
          return result;
        }}
        renderHeader={renderHeader}
        renderRow={renderRow}
        calculateStats={calculateStats}
        itemsPerPage={15}
        errorAction="view VM templates"
        loadingMessage="Loading VM templates..."
        dependencies={[refreshTrigger]}
        minWidth="980px"
      />

      <VmTemplateModal
        isOpen={showModal}
        onClose={handleCloseModal}
        onSuccess={refreshData}
        template={selectedTemplate}
        regions={regions}
        costPlans={costPlans}
      />
    </>
  );
}

// Unified VM Template Modal (create + edit)
interface VmTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  template: AdminVmTemplateInfo | null; // null = create mode
  regions: AdminRegionInfo[];
  costPlans: AdminCostPlanInfo[];
}

const emptyForm = {
  name: "",
  enabled: true,
  expires: "",
  cpu: "1",
  cpu_mfg: "",
  cpu_arch: "",
  cpu_features: [] as string[],
  memory: "1",
  disk_size: "20",
  disk_type: DiskType.SSD,
  disk_interface: DiskInterface.PCIE,
  region_id: 0,
  ip4_count: "1",
  ip6_count: "1",
  // Cost plan
  create_new_cost_plan: true,
  cost_plan_id: 0,
  cost_plan_name: "",
  cost_plan_amount: 0,
  cost_plan_currency: "USD",
  cost_plan_interval_amount: 1,
  cost_plan_interval_type: "month" as "day" | "month" | "year",
  // Resource limits (empty string = uncapped)
  cpu_limit: "",
  network_mbps: "",
  transfer_gb: "",
  disk_iops_read: "",
  disk_iops_write: "",
  disk_mbps_read: "",
  disk_mbps_write: "",
};

function VmTemplateModal({ isOpen, onClose, onSuccess, template, regions, costPlans }: VmTemplateModalProps) {
  const uid = useId();
  const adminApi = useAdminApi();
  const isEdit = template !== null;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadingCostPlan, setLoadingCostPlan] = useState(false);
  const [formData, setFormData] = useState(emptyForm);

  // Populate form when modal opens
  useEffect(() => {
    if (!isOpen) return;

    if (template) {
      // Edit mode — populate from template
      setFormData({
        ...emptyForm,
        name: template.name,
        enabled: template.enabled,
        expires: template.expires ? new Date(template.expires).toISOString().slice(0, 16) : "",
        cpu: template.cpu.toString(),
        cpu_mfg: template.cpu_mfg || "",
        cpu_arch: template.cpu_arch || "",
        cpu_features: template.cpu_features || [],
        memory: Math.round(template.memory / (1024 * 1024 * 1024)).toString(),
        disk_size: Math.round(template.disk_size / (1024 * 1024 * 1024)).toString(),
        disk_type: template.disk_type,
        disk_interface: template.disk_interface,
        region_id: template.region_id,
        ip4_count: (template.ip4_count ?? 1).toString(),
        ip6_count: (template.ip6_count ?? 1).toString(),
        create_new_cost_plan: false,
        cost_plan_id: template.cost_plan_id,
        cost_plan_name: template.cost_plan_name || "",
        cpu_limit: template.cpu_limit != null ? template.cpu_limit.toString() : "",
        network_mbps: template.network_mbps != null ? template.network_mbps.toString() : "",
        transfer_gb: template.transfer_gb != null ? template.transfer_gb.toString() : "",
        disk_iops_read: template.disk_iops_read != null ? template.disk_iops_read.toString() : "",
        disk_iops_write: template.disk_iops_write != null ? template.disk_iops_write.toString() : "",
        disk_mbps_read: template.disk_mbps_read != null ? template.disk_mbps_read.toString() : "",
        disk_mbps_write: template.disk_mbps_write != null ? template.disk_mbps_write.toString() : "",
        // cost_plan amounts loaded async below
        cost_plan_amount: 0,
        cost_plan_currency: "USD",
        cost_plan_interval_amount: 1,
        cost_plan_interval_type: "month",
      });

      // Fetch cost plan details for editing
      setLoadingCostPlan(true);
      adminApi
        .getCostPlan(template.cost_plan_id)
        .then((plan) => {
          setFormData((prev) => ({
            ...prev,
            cost_plan_name: plan.name,
            cost_plan_amount: plan.amount,
            cost_plan_currency: plan.currency,
            cost_plan_interval_amount: plan.interval_amount,
            cost_plan_interval_type: plan.interval_type,
          }));
        })
        .catch((err) => console.error("Failed to load cost plan:", err))
        .finally(() => setLoadingCostPlan(false));
    } else {
      // Create mode — reset to defaults, pick first region/cost plan
      setFormData({
        ...emptyForm,
        region_id: regions[0]?.id ?? 0,
        cost_plan_id: costPlans[0]?.id ?? 0,
      });
    }
  }, [isOpen, template, regions, costPlans, adminApi]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const resourceLimits = {
        cpu_limit: formData.cpu_limit !== "" ? parseFloat(formData.cpu_limit) : null,
        network_mbps: formData.network_mbps !== "" ? parseInt(formData.network_mbps, 10) : null,
        transfer_gb: formData.transfer_gb !== "" ? parseInt(formData.transfer_gb, 10) : null,
        disk_iops_read: formData.disk_iops_read !== "" ? parseInt(formData.disk_iops_read, 10) : null,
        disk_iops_write: formData.disk_iops_write !== "" ? parseInt(formData.disk_iops_write, 10) : null,
        disk_mbps_read: formData.disk_mbps_read !== "" ? parseInt(formData.disk_mbps_read, 10) : null,
        disk_mbps_write: formData.disk_mbps_write !== "" ? parseInt(formData.disk_mbps_write, 10) : null,
      };

      if (isEdit) {
        const updates: Parameters<AdminApi["updateVmTemplate"]>[1] = {
          name: formData.name,
          enabled: formData.enabled,
          expires: formData.expires || null,
          cpu: parseInt(formData.cpu, 10) || 1,
          cpu_mfg: formData.cpu_mfg || null,
          cpu_arch: formData.cpu_arch || null,
          cpu_features: formData.cpu_features,
          memory: (parseFloat(formData.memory) || 1) * 1024 * 1024 * 1024,
          disk_size: (parseFloat(formData.disk_size) || 20) * 1024 * 1024 * 1024,
          disk_type: formData.disk_type,
          disk_interface: formData.disk_interface,
          region_id: formData.region_id,
          ip4_count: parseInt(formData.ip4_count, 10) || 0,
          ip6_count: parseInt(formData.ip6_count, 10) || 0,
          cost_plan_name: formData.cost_plan_name,
          cost_plan_amount: formData.cost_plan_amount,
          cost_plan_currency: formData.cost_plan_currency,
          cost_plan_interval_amount: formData.cost_plan_interval_amount,
          cost_plan_interval_type: formData.cost_plan_interval_type,
          ...resourceLimits,
        };
        await adminApi.updateVmTemplate(template?.id, updates);
      } else {
        const data: Parameters<AdminApi["createVmTemplate"]>[0] = {
          name: formData.name,
          enabled: formData.enabled,
          expires: formData.expires || null,
          cpu: parseInt(formData.cpu, 10) || 1,
          memory: (parseFloat(formData.memory) || 1) * 1024 * 1024 * 1024,
          disk_size: (parseFloat(formData.disk_size) || 20) * 1024 * 1024 * 1024,
          disk_type: formData.disk_type,
          disk_interface: formData.disk_interface,
          region_id: formData.region_id,
          ip4_count: parseInt(formData.ip4_count, 10) || 0,
          ip6_count: parseInt(formData.ip6_count, 10) || 0,
        };
        if (formData.cpu_mfg) data.cpu_mfg = formData.cpu_mfg;
        if (formData.cpu_arch) data.cpu_arch = formData.cpu_arch;
        if (formData.cpu_features.length > 0) data.cpu_features = formData.cpu_features;

        if (formData.create_new_cost_plan) {
          data.cost_plan_name = formData.cost_plan_name || undefined;
          data.cost_plan_amount = formData.cost_plan_amount;
          data.cost_plan_currency = formData.cost_plan_currency;
          data.cost_plan_interval_amount = formData.cost_plan_interval_amount;
          data.cost_plan_interval_type = formData.cost_plan_interval_type;
        } else {
          data.cost_plan_id = formData.cost_plan_id;
        }

        // Only include resource limits if set
        for (const [k, v] of Object.entries(resourceLimits)) {
          if (v !== null) Object.assign(data, { [k]: v });
        }

        await adminApi.createVmTemplate(data);
      }

      onSuccess();
      onClose();
    } catch (error) {
      console.error("Failed to save template:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputCls =
    "w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-md text-white focus:outline-none focus:border-blue-500";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? `Edit Template: ${template?.name}` : "Create VM Template"}
      size="3xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="vm-template-form" disabled={isSubmitting || (isEdit && loadingCostPlan)}>
            {isSubmitting ? (isEdit ? "Saving..." : "Creating...") : isEdit ? "Save Changes" : "Create Template"}
          </Button>
        </>
      }
    >
      <form id="vm-template-form" onSubmit={handleSubmit}>
        <div className="grid grid-cols-2 gap-6">
          {/* Left column — main config */}
          <div className="space-y-4">
            <div>
              <label htmlFor={`${uid}-1`} className="block text-sm font-medium text-gray-300 mb-2">
                Template Name *
              </label>
              <input
                id={`${uid}-1`}
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className={inputCls}
                placeholder="e.g., Basic Ubuntu Server"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor={`${uid}-2`} className="block text-sm font-medium text-gray-300 mb-2">
                  CPU Cores *
                </label>
                <input
                  id={`${uid}-2`}
                  type="number"
                  required
                  value={formData.cpu}
                  onChange={(e) => setFormData({ ...formData, cpu: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor={`${uid}-3`} className="block text-sm font-medium text-gray-300 mb-2">
                  Memory (GB) *
                </label>
                <input
                  id={`${uid}-3`}
                  type="number"
                  required
                  value={formData.memory}
                  onChange={(e) => setFormData({ ...formData, memory: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label htmlFor={`${uid}-4`} className="block text-sm font-medium text-gray-300 mb-2">
                  CPU Mfg
                </label>
                <select
                  id={`${uid}-4`}
                  value={formData.cpu_mfg}
                  onChange={(e) => setFormData({ ...formData, cpu_mfg: e.target.value })}
                  className={inputCls}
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
                <label htmlFor={`${uid}-5`} className="block text-sm font-medium text-gray-300 mb-2">
                  CPU Arch
                </label>
                <select
                  id={`${uid}-5`}
                  value={formData.cpu_arch}
                  onChange={(e) => setFormData({ ...formData, cpu_arch: e.target.value })}
                  className={inputCls}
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
                <span id={`${uid}-6`} className="block text-sm font-medium text-gray-300 mb-2">
                  CPU Features
                </span>
                <MultiSelect
                  labelId={`${uid}-6`}
                  options={Object.values(CpuFeature)}
                  selected={formData.cpu_features}
                  onChange={(features) => setFormData({ ...formData, cpu_features: features })}
                  placeholder="Any"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label htmlFor={`${uid}-7`} className="block text-sm font-medium text-gray-300 mb-2">
                  Disk Size (GB) *
                </label>
                <input
                  id={`${uid}-7`}
                  type="number"
                  required
                  value={formData.disk_size}
                  onChange={(e) => setFormData({ ...formData, disk_size: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor={`${uid}-8`} className="block text-sm font-medium text-gray-300 mb-2">
                  Disk Type *
                </label>
                <select
                  id={`${uid}-8`}
                  required
                  value={formData.disk_type}
                  onChange={(e) => setFormData({ ...formData, disk_type: e.target.value as DiskType })}
                  className={inputCls}
                >
                  <option value={DiskType.HDD}>HDD</option>
                  <option value={DiskType.SSD}>SSD</option>
                </select>
              </div>
              <div>
                <label htmlFor={`${uid}-9`} className="block text-sm font-medium text-gray-300 mb-2">
                  Disk Interface *
                </label>
                <select
                  id={`${uid}-9`}
                  required
                  value={formData.disk_interface}
                  onChange={(e) => setFormData({ ...formData, disk_interface: e.target.value as DiskInterface })}
                  className={inputCls}
                >
                  <option value={DiskInterface.SATA}>SATA</option>
                  <option value={DiskInterface.SCSI}>SCSI</option>
                  <option value={DiskInterface.PCIE}>PCIe</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor={`${uid}-10`} className="block text-sm font-medium text-gray-300 mb-2">
                  IPv4 Addresses
                </label>
                <input
                  id={`${uid}-10`}
                  type="number"
                  min="0"
                  value={formData.ip4_count}
                  onChange={(e) => setFormData({ ...formData, ip4_count: e.target.value })}
                  className={inputCls}
                />
                <p className="mt-1 text-xs text-gray-500">Included in the offer; allocation is all-or-nothing.</p>
              </div>
              <div>
                <label htmlFor={`${uid}-11`} className="block text-sm font-medium text-gray-300 mb-2">
                  IPv6 Addresses
                </label>
                <input
                  id={`${uid}-11`}
                  type="number"
                  min="0"
                  value={formData.ip6_count}
                  onChange={(e) => setFormData({ ...formData, ip6_count: e.target.value })}
                  className={inputCls}
                />
                <p className="mt-1 text-xs text-gray-500">Best-effort: a region with no IPv6 range still provisions.</p>
              </div>
            </div>

            <div>
              <label htmlFor={`${uid}-12`} className="block text-sm font-medium text-gray-300 mb-2">
                Region *
              </label>
              <select
                id={`${uid}-12`}
                required
                value={formData.region_id}
                onChange={(e) => setFormData({ ...formData, region_id: parseInt(e.target.value, 10) })}
                className={inputCls}
              >
                {regions.map((region) => (
                  <option key={region.id} value={region.id}>
                    {region.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Cost Plan */}
            <div className="space-y-3 border-t border-gray-700 pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white uppercase tracking-wide">Cost Plan</h3>
                {!isEdit && (
                  <div className="flex items-center space-x-2">
                    <label htmlFor={`${uid}-13`} className="text-sm text-gray-300">
                      Create new:
                    </label>
                    <input
                      id={`${uid}-13`}
                      type="checkbox"
                      checked={formData.create_new_cost_plan}
                      onChange={(e) => setFormData({ ...formData, create_new_cost_plan: e.target.checked })}
                      className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                    />
                  </div>
                )}
              </div>

              {!isEdit && !formData.create_new_cost_plan ? (
                <div>
                  <label htmlFor={`${uid}-14`} className="block text-sm font-medium text-gray-300 mb-2">
                    Existing Cost Plan *
                  </label>
                  <select
                    id={`${uid}-14`}
                    required
                    value={formData.cost_plan_id}
                    onChange={(e) => setFormData({ ...formData, cost_plan_id: parseInt(e.target.value, 10) })}
                    className={inputCls}
                  >
                    {costPlans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.name} — {formatCurrency(plan.amount, plan.currency)}/
                        {plan.interval_amount === 1
                          ? plan.interval_type
                          : `${plan.interval_amount} ${plan.interval_type}s`}
                      </option>
                    ))}
                  </select>
                </div>
              ) : loadingCostPlan ? (
                <div className="text-sm text-gray-400">Loading cost plan...</div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label htmlFor={`${uid}-15`} className="block text-sm font-medium text-gray-300 mb-2">
                      {isEdit ? "Cost Plan Name *" : "Cost Plan Name"}
                    </label>
                    <input
                      id={`${uid}-15`}
                      type="text"
                      required={isEdit}
                      value={formData.cost_plan_name}
                      onChange={(e) => setFormData({ ...formData, cost_plan_name: e.target.value })}
                      className={inputCls}
                      placeholder={isEdit ? "" : "Auto-generated from template name"}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <MoneyInput
                      label="Amount"
                      required
                      amount={formData.cost_plan_amount}
                      currency={formData.cost_plan_currency}
                      onChange={({ amount, currency }) =>
                        setFormData({ ...formData, cost_plan_amount: amount, cost_plan_currency: currency })
                      }
                    />
                    <IntervalInput
                      label="Interval"
                      required
                      amount={formData.cost_plan_interval_amount}
                      type={formData.cost_plan_interval_type}
                      onChange={({ amount, type }) =>
                        setFormData({
                          ...formData,
                          cost_plan_interval_amount: amount,
                          cost_plan_interval_type: type,
                        })
                      }
                    />
                  </div>
                </div>
              )}
            </div>

            <div>
              <label htmlFor={`${uid}-16`} className="block text-sm font-medium text-gray-300 mb-2">
                Expires (optional)
              </label>
              <input
                id={`${uid}-16`}
                type="datetime-local"
                value={formData.expires}
                onChange={(e) => setFormData({ ...formData, expires: e.target.value })}
                className={inputCls}
              />
            </div>

            <div className="flex items-center">
              <input
                type="checkbox"
                id="vm-template-enabled"
                checked={formData.enabled}
                onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
              />
              <label htmlFor="vm-template-enabled" className="ml-2 text-sm text-gray-300">
                Template enabled
              </label>
            </div>
          </div>

          {/* Right column — resource limits */}
          <div className="space-y-4 pl-6 border-l border-gray-700">
            <h3 className="text-sm font-semibold text-white uppercase tracking-wide">
              Resource Limits
              <span className="ml-2 text-xs font-normal normal-case text-gray-400">leave blank for uncapped</span>
            </h3>
            <div>
              <label htmlFor={`${uid}-17`} className="block text-sm font-medium text-gray-300 mb-2">
                CPU Limit (e.g. 0.5 = 50%)
              </label>
              <input
                id={`${uid}-17`}
                type="number"
                min="0"
                max="1"
                step="0.01"
                value={formData.cpu_limit}
                onChange={(e) => setFormData({ ...formData, cpu_limit: e.target.value })}
                className={inputCls}
                placeholder="Uncapped"
              />
            </div>
            <div>
              <label htmlFor={`${uid}-18`} className="block text-sm font-medium text-gray-300 mb-2">
                Network Bandwidth (Mbit/s)
              </label>
              <input
                id={`${uid}-18`}
                type="number"
                min="0"
                value={formData.network_mbps}
                onChange={(e) => setFormData({ ...formData, network_mbps: e.target.value })}
                className={inputCls}
                placeholder="Uncapped"
              />
            </div>
            <div>
              <label htmlFor={`${uid}-19`} className="block text-sm font-medium text-gray-300 mb-2">
                Monthly Transfer (GB out)
              </label>
              <input
                id={`${uid}-19`}
                type="number"
                min="0"
                step="1"
                value={formData.transfer_gb}
                onChange={(e) => setFormData({ ...formData, transfer_gb: e.target.value })}
                className={inputCls}
                placeholder="Unmetered"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor={`${uid}-20`} className="block text-sm font-medium text-gray-300 mb-2">
                  Disk Read IOPS
                </label>
                <input
                  id={`${uid}-20`}
                  type="number"
                  min="0"
                  value={formData.disk_iops_read}
                  onChange={(e) => setFormData({ ...formData, disk_iops_read: e.target.value })}
                  className={inputCls}
                  placeholder="Uncapped"
                />
              </div>
              <div>
                <label htmlFor={`${uid}-21`} className="block text-sm font-medium text-gray-300 mb-2">
                  Disk Write IOPS
                </label>
                <input
                  id={`${uid}-21`}
                  type="number"
                  min="0"
                  value={formData.disk_iops_write}
                  onChange={(e) => setFormData({ ...formData, disk_iops_write: e.target.value })}
                  className={inputCls}
                  placeholder="Uncapped"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor={`${uid}-22`} className="block text-sm font-medium text-gray-300 mb-2">
                  Disk Read MB/s
                </label>
                <input
                  id={`${uid}-22`}
                  type="number"
                  min="0"
                  value={formData.disk_mbps_read}
                  onChange={(e) => setFormData({ ...formData, disk_mbps_read: e.target.value })}
                  className={inputCls}
                  placeholder="Uncapped"
                />
              </div>
              <div>
                <label htmlFor={`${uid}-23`} className="block text-sm font-medium text-gray-300 mb-2">
                  Disk Write MB/s
                </label>
                <input
                  id={`${uid}-23`}
                  type="number"
                  min="0"
                  value={formData.disk_mbps_write}
                  onChange={(e) => setFormData({ ...formData, disk_mbps_write: e.target.value })}
                  className={inputCls}
                  placeholder="Uncapped"
                />
              </div>
            </div>
          </div>
        </div>
      </form>
    </Modal>
  );
}
