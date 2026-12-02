import {
  ArrowDownTrayIcon,
  ArrowPathIcon,
  CogIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
  UserIcon,
} from "@heroicons/react/24/outline";
import clsx from "clsx";
import { useEffect, useId, useState } from "react";
import { Button } from "../components/Button";
import { HostDiskEditor } from "../components/HostDiskEditor";
import { Modal } from "../components/Modal";
import { MultiSelect } from "../components/MultiSelect";
import { PaginatedTable } from "../components/PaginatedTable";
import { Pill } from "../components/Pill";
import { ProxmoxTokenInput } from "../components/ProxmoxTokenInput";
import { StatsHeader } from "../components/StatsHeader";
import { StatusBadge } from "../components/StatusBadge";
import { useAdminApi } from "../hooks/useAdminApi";
import { useToast } from "../hooks/useToast";
import type { AdminApi, AdminHostInfo, AdminRegionInfo, AdminUnmanagedVm, AdminUserInfo } from "../lib/api";
import { CpuArch, CpuFeature, CpuMfg } from "../lib/api";
import { confirmDialog } from "../services/confirmService";
import { formatBytes } from "../utils/formatBytes";

/**
 * Colour a per-resource quota usage figure (0..1, where 1 = quota exhausted).
 *
 * A host is only as free as its most constrained dimension, so each usage
 * figure is graded on its own: green while there is headroom, then
 * yellow/orange/red as it approaches the quota. Averaging the dimensions would
 * hide a single maxed-out resource that already blocks provisioning.
 */
const usageColor = (load: number): string => {
  if (load >= 1) return "text-red-400";
  if (load >= 0.9) return "text-orange-400";
  if (load >= 0.75) return "text-yellow-400";
  return "text-slate-300";
};

/** Fill colour for a per-disk usage bar, matching the thresholds used by {@link usageColor}. */
const usageBarColor = (load: number): string => {
  if (load >= 1) return "bg-red-500";
  if (load >= 0.9) return "bg-orange-500";
  if (load >= 0.75) return "bg-yellow-500";
  return "bg-blue-500";
};

export function HostsPage() {
  const adminApi = useAdminApi();
  const [showEditModal, setShowEditModal] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDiskEditor, setShowDiskEditor] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [selectedHost, setSelectedHost] = useState<AdminHostInfo | null>(null);
  const [patchingHostId, setPatchingHostId] = useState<number | null>(null);
  const [regions, setRegions] = useState<AdminRegionInfo[]>([]);
  const { success, error: toastError } = useToast();
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const refreshData = () => {
    setRefreshTrigger((prev) => prev + 1);
  };

  // Load regions when component mounts
  useEffect(() => {
    adminApi
      .getRegions({ limit: 100 })
      .then((response) => {
        setRegions(response.data);
      })
      .catch(console.error);
  }, [adminApi]);

  const handleEdit = (host: AdminHostInfo) => {
    setSelectedHost(host);
    setShowEditModal(true);
  };

  const handleCreate = () => {
    setShowCreateModal(true);
  };

  const handleManageDisks = (host: AdminHostInfo) => {
    setSelectedHost(host);
    setShowDiskEditor(true);
  };

  const handleImport = (host: AdminHostInfo) => {
    setSelectedHost(host);
    setShowImportModal(true);
  };

  /**
   * Delete a host.
   *
   * The API refuses this while the host has active VMs, and a host that ever
   * ran one keeps its row flagged deleted rather than going away, because those
   * VMs are billing history pointing at it. The dialog says so, because "delete"
   * that sometimes means "retire" is worth spelling out before it is clicked.
   */
  const handleDelete = async (host: AdminHostInfo) => {
    if (
      !(await confirmDialog({
        title: "Delete Host",
        message: `Delete "${host.name}"? This is refused while the host has active VMs, so move or delete those first. A host that never ran a VM is removed with its disk records; one that did keeps its row, hidden from this list and forced disabled, so its VMs still resolve the host they ran on.`,
      }))
    ) {
      return;
    }
    try {
      const result = await adminApi.deleteHost(host.id);
      success(result.message);
      refreshData();
    } catch (err) {
      toastError(err instanceof Error ? err.message : "Failed to delete host");
    }
  };

  /**
   * Queue a resource sync for one host. The worker rewrites cpu/memory and
   * disks from the hypervisor, so refresh the table once the job is queued.
   */
  const handlePatch = async (host: AdminHostInfo) => {
    setPatchingHostId(host.id);
    try {
      const res = await adminApi.patchHost(host.id);
      success(`Host sync job dispatched for ${host.name} (Job ID: ${res.job_id})`);
    } catch (err) {
      console.error("Failed to dispatch host patch job:", err);
      toastError(err instanceof Error ? err.message : "Failed to dispatch host sync job");
    } finally {
      setPatchingHostId(null);
    }
  };

  const renderHeader = () => (
    <>
      <th className="w-12">ID</th>
      <th>Host</th>
      <th>Resources</th>
      <th>Disks</th>
      <th>Load (set / actual)</th>
      <th>Status</th>
      <th className="text-right">Actions</th>
    </>
  );

  const renderRow = (host: AdminHostInfo, index: number) => (
    <tr key={host.id || index}>
      <td className="whitespace-nowrap align-top text-white">{host.id}</td>
      {/* Host: name / kind · region · status / vlan · mtu */}
      <td className="align-top">
        <div className="min-w-0 max-w-[18rem]">
          <div className="truncate font-medium text-white" title={host.name}>
            {host.name}
          </div>
          <div className="mt-1 flex items-center gap-1.5">
            <Pill variant="secondary">{host.kind}</Pill>
            <span
              className={`inline-flex px-1.5 py-0.5 text-xs font-medium rounded ${
                host.region.enabled ? "bg-green-900 text-green-300" : "bg-red-900 text-red-300"
              }`}
            >
              {host.region.enabled ? "Active" : "Inactive"}
            </span>
            {host.sunset_date && (
              <span
                className="inline-flex px-1.5 py-0.5 text-xs font-medium rounded bg-amber-900 text-amber-300"
                title={`Sunsetting on ${new Date(host.sunset_date).toLocaleDateString()}`}
              >
                Sunset {new Date(host.sunset_date).toLocaleDateString()}
              </span>
            )}
          </div>
          <div className="mt-0.5 truncate text-xs text-slate-400" title={host.region.name}>
            {host.region.name}
          </div>
          {(host.vlan_id || host.mtu) && (
            <div className="mt-0.5 text-xs text-slate-500">
              {host.vlan_id ? `VLAN ${host.vlan_id}` : ""}
              {host.vlan_id && host.mtu ? " · " : ""}
              {host.mtu ? `MTU ${host.mtu}` : ""}
            </div>
          )}
        </div>
      </td>
      {/* Resources: CPU / RAM */}
      <td className="align-top text-gray-300">
        <div className="min-w-0 max-w-[12rem]">
          <div className="truncate">
            <span className="font-medium">{host.cpu}</span> cores
            {(host.cpu_mfg && host.cpu_mfg !== "unknown") || (host.cpu_arch && host.cpu_arch !== "unknown") ? (
              <span className="text-slate-500 text-xs ml-1">
                (
                {[
                  host.cpu_mfg && host.cpu_mfg !== "unknown" ? host.cpu_mfg : null,
                  host.cpu_arch && host.cpu_arch !== "unknown" ? host.cpu_arch : null,
                ]
                  .filter(Boolean)
                  .join(" - ")}
                )
              </span>
            ) : null}
          </div>
          <div className="mt-0.5 text-xs text-slate-400">{formatBytes(host.memory)} RAM</div>
        </div>
      </td>
      {/* Disks — usage is reported per disk: a host is only as free as the disk a new VM
          lands on. One aligned row per disk so several disks scan vertically. */}
      <td className="align-top text-gray-300">
        <div className="min-w-0 max-w-[20rem] space-y-2">
          <div className="space-y-1">
            {host.disks.map((disk) => {
              // Percentages are of the real disk size; the load factor (the ceiling
              // provisioning may reach) is shown once per host below. Colour grades on
              // `disk.load` — usage against that ceiling — since that is what blocks placement.
              const realLoad = disk.usage != null ? disk.usage / disk.size : null;
              const quotaLoad = disk.load;
              return (
                <div
                  key={disk.id}
                  className="grid grid-cols-[4.5rem_3rem_2.25rem_1fr] items-center gap-2 text-xs"
                  title={
                    disk.usage != null && quotaLoad != null
                      ? `${disk.name} — ${disk.kind.toUpperCase()} ${disk.interface.toUpperCase()} — ${formatBytes(
                          disk.usage,
                        )} of ${formatBytes(disk.size)} allocated to VMs. Provisioning is allowed up to ${(
                          host.load_disk * 100
                        ).toFixed(0)}% of the disk, which is ${(quotaLoad * 100).toFixed(0)}% used.`
                      : `${disk.name} — ${disk.kind.toUpperCase()} ${disk.interface.toUpperCase()} — usage unavailable`
                  }
                >
                  <span className="truncate font-mono text-purple-400">{disk.name}</span>
                  <div className="h-1.5 w-full overflow-hidden rounded bg-slate-700">
                    {realLoad != null && (
                      <div
                        className={`h-full ${usageBarColor(quotaLoad ?? realLoad)}`}
                        style={{ width: `${Math.min(realLoad, 1) * 100}%` }}
                      />
                    )}
                  </div>
                  <span className={clsx("text-right font-medium tabular-nums", usageColor(quotaLoad ?? 0))}>
                    {realLoad != null ? `${(realLoad * 100).toFixed(0)}%` : "—"}
                  </span>
                  <span className="truncate text-slate-500 tabular-nums">
                    {disk.usage != null ? formatBytes(disk.usage) : "—"} / {formatBytes(disk.size)}
                    {!disk.enabled && <span className="ml-1 text-red-400">off</span>}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => handleManageDisks(host)} className="px-3 py-1 text-xs">
              <CogIcon className="h-3 w-3 mr-1" />
              Manage Disks ({host.disks.length})
            </Button>
            <span
              className="text-xs text-slate-500"
              title="Disk load factor: provisioning may fill each disk to this share of its size"
            >
              max {(host.load_disk * 100).toFixed(0)}%
            </span>
          </div>
        </div>
      </td>
      {/* Load factors + active VMs */}
      <td className="align-top text-gray-300">
        <div className="text-xs space-y-0.5">
          {/* Disk is deliberately absent: its per-disk usage is shown in the Disks column,
              since the averaged figure hides a single full disk that already blocks placement */}
          {(
            [
              ["CPU", host.load_cpu, host.calculated_load.cpu_load],
              ["RAM", host.load_memory, host.calculated_load.memory_load],
            ] as const
          ).map(([label, factor, used]) => (
            <div key={label}>
              {label} {(factor * 100).toFixed(0)}% /{" "}
              <span
                className={`font-medium ${usageColor(used)}`}
                title={
                  used >= 1
                    ? `${label} quota exhausted — this host cannot take more VMs`
                    : `${(used * 100).toFixed(0)}% of the ${label} quota used`
                }
              >
                {(used * 100).toFixed(0)}%
              </span>
            </div>
          ))}
          <div className="mt-1">
            <span
              className={`inline-flex px-1.5 py-0.5 font-medium rounded ${
                host.calculated_load.active_vms > 0 ? "bg-blue-900 text-blue-300" : "bg-gray-600 text-gray-400"
              }`}
            >
              {host.calculated_load.active_vms} VMs
            </span>
          </div>
        </div>
      </td>
      <td className="whitespace-nowrap align-top">
        {host.deleted ? (
          <StatusBadge status="inactive" colorOverride="bg-red-500/10 text-red-300 ring-1 ring-inset ring-red-500/30">
            Deleted
          </StatusBadge>
        ) : (
          <StatusBadge status={host.enabled ? "enabled" : "disabled"} />
        )}
      </td>
      <td className="text-right align-top">
        <div className="flex justify-end gap-1">
          {host.kind === "proxmox" && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => handleImport(host)}
              className="p-1"
              title="Import existing VMs"
            >
              <ArrowDownTrayIcon className="h-4 w-4" />
            </Button>
          )}
          <Button
            size="sm"
            variant="secondary"
            onClick={() => handlePatch(host)}
            className="p-1"
            disabled={patchingHostId === host.id}
            title="Sync host resources (cpu/memory/disks) from the hypervisor"
          >
            <ArrowPathIcon className={clsx("h-4 w-4", patchingHostId === host.id && "animate-spin")} />
          </Button>
          <Button size="sm" variant="secondary" onClick={() => handleEdit(host)} className="p-1" title="Edit host">
            <PencilIcon className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => handleDelete(host)}
            className="text-red-400 hover:text-red-300 p-1"
            title="Delete host"
          >
            <TrashIcon className="h-4 w-4" />
          </Button>
        </div>
      </td>
    </tr>
  );

  const calculateStats = (hosts: AdminHostInfo[], totalItems: number) => {
    const stats = {
      total: totalItems,
      enabled: hosts.filter((host) => host.enabled).length,
      disabled: hosts.filter((host) => !host.enabled).length,
      totalCPU: hosts.reduce((sum, host) => sum + host.cpu, 0),
      totalMemory: hosts.reduce((sum, host) => sum + host.memory, 0),
      totalDisks: hosts.reduce((sum, host) => sum + host.disks.length, 0),
      totalDiskSpace: hosts.reduce(
        (sum, host) => sum + host.disks.reduce((diskSum, disk) => diskSum + disk.size, 0),
        0,
      ),
    };

    return (
      <StatsHeader
        title="Hosts"
        stats={[
          { label: "Total", value: stats.total },
          { label: "Enabled", value: stats.enabled, tone: "success" },
          { label: "Disabled", value: stats.disabled, tone: "danger" },
          { label: "CPU", value: `${stats.totalCPU} cores`, tone: "accent" },
          { label: "Memory", value: formatBytes(stats.totalMemory), tone: "purple" },
          { label: "Disks", value: `${stats.totalDisks} (${formatBytes(stats.totalDiskSpace)})`, tone: "orange" },
        ]}
        actions={
          <Button onClick={handleCreate} className="flex items-center gap-2">
            <PlusIcon className="h-4 w-4" />
            Create Host
          </Button>
        }
      />
    );
  };

  return (
    <div className="space-y-6">
      <PaginatedTable
        apiCall={(params) => adminApi.getHosts(params)}
        renderHeader={renderHeader}
        renderRow={renderRow}
        calculateStats={calculateStats}
        itemsPerPage={20}
        errorAction="view hosts"
        loadingMessage="Loading hosts..."
        dependencies={[refreshTrigger]}
        minWidth="900px"
      />

      {/* Create Host Modal */}
      <CreateHostModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSuccess={refreshData}
        regions={regions}
      />

      {/* Edit Host Modal */}
      {selectedHost && (
        <EditHostModal
          isOpen={showEditModal}
          onClose={() => {
            setShowEditModal(false);
            setSelectedHost(null);
          }}
          host={selectedHost}
          onSuccess={refreshData}
          regions={regions}
        />
      )}

      {/* Host Disk Editor Modal */}
      {selectedHost && (
        <HostDiskEditor
          isOpen={showDiskEditor}
          onClose={() => {
            setShowDiskEditor(false);
            setSelectedHost(null);
          }}
          host={selectedHost}
          onSuccess={refreshData}
        />
      )}

      {/* Import VM Modal */}
      {selectedHost && (
        <ImportVmModal
          isOpen={showImportModal}
          onClose={() => {
            setShowImportModal(false);
            setSelectedHost(null);
          }}
          host={selectedHost}
          onSuccess={refreshData}
        />
      )}
    </div>
  );
}

// Create Host Modal Component
function CreateHostModal({
  isOpen,
  onClose,
  onSuccess,
  regions,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  regions: AdminRegionInfo[];
}) {
  const uid = useId();
  const adminApi = useAdminApi();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    ip: "",
    api_token: "",
    region_id: "",
    kind: "proxmox",
    vlan_id: "",
    mtu: "",
    sunset_date: "",
    cpu: 0,
    cpu_mfg: "",
    cpu_arch: "",
    cpu_features: [] as string[],
    memory: 0,
    enabled: true,
    load_cpu: 1.0,
    load_memory: 1.0,
    load_disk: 1.0,
    ssh_user: "",
    ssh_key: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const hostData: Parameters<AdminApi["createHost"]>[0] = {
        name: formData.name,
        ip: formData.ip,
        api_token: formData.api_token,
        region_id: parseInt(formData.region_id, 10),
        kind: formData.kind,
        cpu: formData.cpu,
        memory: formData.memory,
        enabled: formData.enabled,
        load_cpu: formData.load_cpu,
        load_memory: formData.load_memory,
        load_disk: formData.load_disk,
      };

      if (formData.vlan_id) {
        hostData.vlan_id = parseInt(formData.vlan_id, 10);
      }
      if (formData.mtu) {
        hostData.mtu = parseInt(formData.mtu, 10);
      }
      if (formData.sunset_date) {
        hostData.sunset_date = new Date(formData.sunset_date).toISOString();
      }
      if (formData.cpu_mfg) {
        hostData.cpu_mfg = formData.cpu_mfg;
      }
      if (formData.cpu_arch) {
        hostData.cpu_arch = formData.cpu_arch;
      }
      if (formData.cpu_features.length > 0) {
        hostData.cpu_features = formData.cpu_features;
      }
      if (formData.ssh_user) {
        hostData.ssh_user = formData.ssh_user;
      }
      if (formData.ssh_key) {
        hostData.ssh_key = formData.ssh_key;
      }

      await adminApi.createHost(hostData);
      onSuccess();
      onClose();
      // Reset form
      setFormData({
        name: "",
        ip: "",
        api_token: "",
        region_id: "",
        kind: "proxmox",
        vlan_id: "",
        mtu: "",
        sunset_date: "",
        cpu: 0,
        cpu_mfg: "",
        cpu_arch: "",
        cpu_features: [],
        memory: 0,
        enabled: true,
        load_cpu: 1.0,
        load_memory: 1.0,
        load_disk: 1.0,
        ssh_user: "",
        ssh_key: "",
      });
    } catch (error) {
      console.error("Failed to create host:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Create Host" size="3xl">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor={`${uid}-1`} className="block text-xs font-medium text-white mb-2">
              Host Name*
            </label>
            <input
              id={`${uid}-1`}
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className=""
              placeholder="Host name"
              required
            />
          </div>
          <div>
            <label htmlFor={`${uid}-2`} className="block text-xs font-medium text-white mb-2">
              IP Address*
            </label>
            <input
              id={`${uid}-2`}
              type="text"
              value={formData.ip}
              onChange={(e) => setFormData({ ...formData, ip: e.target.value })}
              className=""
              placeholder="192.168.1.100"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor={`${uid}-3`} className="block text-xs font-medium text-white mb-2">
              Region*
            </label>
            <select
              id={`${uid}-3`}
              value={formData.region_id}
              onChange={(e) => setFormData({ ...formData, region_id: e.target.value })}
              className=""
              required
            >
              <option value="">Select Region</option>
              {regions.map((region) => (
                <option key={region.id} value={region.id}>
                  {region.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-4`} className="block text-xs font-medium text-white mb-2">
              Host Type*
            </label>
            <select
              id={`${uid}-4`}
              value={formData.kind}
              onChange={(e) => setFormData({ ...formData, kind: e.target.value })}
              className=""
              required
            >
              <option value="proxmox">Proxmox</option>
              <option value="libvirt">Libvirt</option>
            </select>
          </div>
        </div>

        <div>
          <span id={`${uid}-5-label`} className="block text-xs font-medium text-white mb-2">
            API Token*
          </span>
          {formData.kind === "proxmox" ? (
            <ProxmoxTokenInput
              labelId={`${uid}-5-label`}
              value={formData.api_token}
              onChange={(token) => setFormData({ ...formData, api_token: token })}
              required
            />
          ) : (
            <input
              aria-labelledby={`${uid}-5-label`}
              type="text"
              value={formData.api_token}
              onChange={(e) => setFormData({ ...formData, api_token: e.target.value })}
              className=""
              placeholder="API token for host communication"
              required
            />
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor={`${uid}-6`} className="block text-xs font-medium text-white mb-2">
              CPU Cores*
            </label>
            <input
              id={`${uid}-6`}
              type="number"
              min="1"
              value={formData.cpu}
              onChange={(e) => setFormData({ ...formData, cpu: parseInt(e.target.value, 10) || 0 })}
              className=""
              required
            />
          </div>
          <div>
            <label htmlFor={`${uid}-7`} className="block text-xs font-medium text-white mb-2">
              Memory (GB)*
            </label>
            <input
              id={`${uid}-7`}
              type="number"
              min="1"
              value={formData.memory ? Math.round(formData.memory / (1024 * 1024 * 1024)) : 0}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  memory: (parseInt(e.target.value, 10) || 0) * 1024 * 1024 * 1024,
                })
              }
              className=""
              required
            />
          </div>
          <div>
            <label htmlFor={`${uid}-8`} className="block text-xs font-medium text-white mb-2">
              VLAN ID
            </label>
            <input
              id={`${uid}-8`}
              type="number"
              value={formData.vlan_id}
              onChange={(e) => setFormData({ ...formData, vlan_id: e.target.value })}
              className=""
              placeholder="Optional"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label htmlFor={`${uid}-9`} className="block text-xs font-medium text-white mb-2">
              CPU Manufacturer
            </label>
            <select
              id={`${uid}-9`}
              value={formData.cpu_mfg}
              onChange={(e) => setFormData({ ...formData, cpu_mfg: e.target.value })}
              className=""
            >
              <option value="">Select...</option>
              {Object.values(CpuMfg).map((mfg) => (
                <option key={mfg} value={mfg}>
                  {mfg.charAt(0).toUpperCase() + mfg.slice(1)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-10`} className="block text-xs font-medium text-white mb-2">
              CPU Architecture
            </label>
            <select
              id={`${uid}-10`}
              value={formData.cpu_arch}
              onChange={(e) => setFormData({ ...formData, cpu_arch: e.target.value })}
              className=""
            >
              <option value="">Select...</option>
              {Object.values(CpuArch).map((arch) => (
                <option key={arch} value={arch}>
                  {arch}
                </option>
              ))}
            </select>
          </div>
          <div>
            <span id={`${uid}-11`} className="block text-xs font-medium text-white mb-2">
              CPU Features
            </span>
            <MultiSelect
              labelId={`${uid}-11`}
              options={Object.values(CpuFeature)}
              selected={formData.cpu_features}
              onChange={(features) => setFormData({ ...formData, cpu_features: features })}
              placeholder="Any"
            />
          </div>
          <div>
            <label htmlFor={`${uid}-12`} className="block text-xs font-medium text-white mb-2">
              MTU
            </label>
            <input
              id={`${uid}-12`}
              type="number"
              value={formData.mtu}
              onChange={(e) => setFormData({ ...formData, mtu: e.target.value })}
              className=""
              placeholder="1500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor={`${uid}-13`} className="block text-xs font-medium text-white mb-2">
              SSH User
            </label>
            <input
              id={`${uid}-13`}
              type="text"
              value={formData.ssh_user}
              onChange={(e) => setFormData({ ...formData, ssh_user: e.target.value })}
              className=""
              placeholder="root"
            />
          </div>
          <div>
            <label htmlFor={`${uid}-14`} className="block text-xs font-medium text-white mb-2">
              SSH Key
            </label>
            <textarea
              id={`${uid}-14`}
              value={formData.ssh_key}
              onChange={(e) => setFormData({ ...formData, ssh_key: e.target.value })}
              className="min-h-[80px]"
              placeholder="SSH private key (optional)"
            />
          </div>
        </div>

        <div>
          <h4 className="text-sm font-medium text-white mb-2">Load Factors</h4>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label htmlFor={`${uid}-15`} className="block text-xs font-medium text-white mb-2">
                CPU Load (%)
              </label>
              <input
                id={`${uid}-15`}
                type="number"
                step="1"
                min="0"
                max="500"
                value={Math.round(formData.load_cpu * 100)}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    load_cpu: (parseFloat(e.target.value) || 0) / 100,
                  })
                }
                className=""
              />
            </div>
            <div>
              <label htmlFor={`${uid}-16`} className="block text-xs font-medium text-white mb-2">
                Memory Load (%)
              </label>
              <input
                id={`${uid}-16`}
                type="number"
                step="1"
                min="0"
                max="500"
                value={Math.round(formData.load_memory * 100)}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    load_memory: (parseFloat(e.target.value) || 0) / 100,
                  })
                }
                className=""
              />
            </div>
            <div>
              <label htmlFor={`${uid}-17`} className="block text-xs font-medium text-white mb-2">
                Disk Load (%)
              </label>
              <input
                id={`${uid}-17`}
                type="number"
                step="1"
                min="0"
                max="500"
                value={Math.round(formData.load_disk * 100)}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    load_disk: (parseFloat(e.target.value) || 0) / 100,
                  })
                }
                className=""
              />
            </div>
          </div>
        </div>

        <div>
          <label htmlFor={`${uid}-18`} className="block text-xs font-medium text-white mb-2">
            Sunset Date
          </label>
          <input
            id={`${uid}-18`}
            type="date"
            value={formData.sunset_date}
            onChange={(e) => setFormData({ ...formData, sunset_date: e.target.value })}
            className=""
          />
          <p className="mt-1 text-xs text-slate-400">
            Decommission date. Setting it disables the host for new VMs; existing VMs keep running and can renew only up
            to this date.
          </p>
        </div>

        <div className="flex items-center">
          <input
            type="checkbox"
            id="enabled-create"
            checked={formData.enabled}
            onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
            className=""
          />
          <label htmlFor="enabled-create" className="ml-2 text-xs text-white">
            Host Enabled
          </label>
        </div>

        <div className="flex justify-end space-x-3 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? "Creating..." : "Create Host"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// Edit Host Modal Component
function EditHostModal({
  isOpen,
  onClose,
  host,
  onSuccess,
  regions,
}: {
  isOpen: boolean;
  onClose: () => void;
  host: AdminHostInfo;
  onSuccess: () => void;
  regions: AdminRegionInfo[];
}) {
  const uid = useId();
  const adminApi = useAdminApi();
  const [loading, setLoading] = useState(false);
  // A marketplace node runs on hardware LNVPS does not own: its address comes
  // from the tunnel it was allocated, its hardware from its own report, and it
  // has neither a Proxmox token nor an SSH account to give us. Editing any of
  // those here writes a value the next patch overwrites, or breaks the host.
  const isNode = host.kind === "marketplace_node";
  const [formData, setFormData] = useState({
    name: host.name || "",
    ip: host.ip || "",
    api_token: "", // Don't pre-fill for security
    region_id: host.region.id.toString(),
    kind: host.kind || "proxmox",
    vlan_id: host.vlan_id?.toString() || "",
    mtu: host.mtu?.toString() || "",
    sunset_date: host.sunset_date ? host.sunset_date.slice(0, 10) : "",
    cpu_mfg: host.cpu_mfg || "",
    cpu_arch: host.cpu_arch || "",
    cpu_features: host.cpu_features || [],
    enabled: host.enabled,
    load_cpu: host.load_cpu,
    load_memory: host.load_memory,
    load_disk: host.load_disk,
    ssh_user: host.ssh_user || "",
    ssh_key: "", // Don't pre-fill for security
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const updates: Parameters<AdminApi["updateHost"]>[1] = {
        name: formData.name || undefined,
        region_id: parseInt(formData.region_id, 10) || undefined,
        sunset_date: formData.sunset_date ? new Date(formData.sunset_date).toISOString() : null,
        enabled: formData.enabled,
        load_cpu: formData.load_cpu,
        load_memory: formData.load_memory,
        load_disk: formData.load_disk,
      };

      // A host's kind is not editable. It selects which client drives the host,
      // and this form used to send it unconditionally from a select that had no
      // option for `marketplace_node` — so opening the dialog on a node and
      // saving turned it into a Proxmox host with a tunnel address for a URL.
      if (!isNode) {
        updates.ip = formData.ip || undefined;
        updates.vlan_id = formData.vlan_id ? parseInt(formData.vlan_id, 10) : null;
        updates.mtu = formData.mtu ? parseInt(formData.mtu, 10) : null;
        // Only include API token if it was entered
        if (formData.api_token) {
          updates.api_token = formData.api_token;
        }
        if (formData.cpu_mfg) {
          updates.cpu_mfg = formData.cpu_mfg;
        }
        if (formData.cpu_arch) {
          updates.cpu_arch = formData.cpu_arch;
        }
        updates.cpu_features = formData.cpu_features.length > 0 ? formData.cpu_features : [];
        if (formData.ssh_user) {
          updates.ssh_user = formData.ssh_user;
        }
        if (formData.ssh_key) {
          updates.ssh_key = formData.ssh_key;
        }
      }

      await adminApi.updateHost(host.id, updates);
      onSuccess();
      onClose();
    } catch (error) {
      console.error("Failed to update host:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Edit Host" size="3xl">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor={`${uid}-1`} className="block text-xs font-medium text-white mb-2">
              Host Name
            </label>
            <input
              id={`${uid}-1`}
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className=""
              placeholder="Host name"
              required
            />
          </div>
          <div>
            <label htmlFor={`${uid}-2`} className="block text-xs font-medium text-white mb-2">
              {isNode ? "Tunnel Address" : "IP Address"}
            </label>
            {isNode ? (
              <p className="text-sm text-gray-300 font-mono py-2">{host.ip || "not allocated yet"}</p>
            ) : (
              <input
                id={`${uid}-2`}
                type="text"
                value={formData.ip}
                onChange={(e) => setFormData({ ...formData, ip: e.target.value })}
                className=""
                placeholder="192.168.1.100"
                required
              />
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor={`${uid}-3`} className="block text-xs font-medium text-white mb-2">
              Region
            </label>
            <select
              id={`${uid}-3`}
              value={formData.region_id}
              onChange={(e) => setFormData({ ...formData, region_id: e.target.value })}
              className=""
              required
            >
              <option value="">Select Region</option>
              {regions.map((region) => (
                <option key={region.id} value={region.id}>
                  {region.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <span className="block text-xs font-medium text-white mb-2">Host Type</span>
            <p className="text-sm text-gray-300 py-2">{host.kind}</p>
          </div>
        </div>

        <div className={isNode ? "hidden" : undefined}>
          <span id={`${uid}-4-label`} className="block text-xs font-medium text-white mb-2">
            API Token
          </span>
          {formData.kind === "proxmox" ? (
            <ProxmoxTokenInput
              labelId={`${uid}-4-label`}
              value={formData.api_token}
              onChange={(token) => setFormData({ ...formData, api_token: token })}
            />
          ) : (
            <input
              aria-labelledby={`${uid}-4-label`}
              type="text"
              value={formData.api_token}
              onChange={(e) => setFormData({ ...formData, api_token: e.target.value })}
              className=""
              placeholder="Leave empty to keep current token"
            />
          )}
          <p className="text-xs text-gray-400 mt-1">Leave empty to keep current token</p>
        </div>

        <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${isNode ? "hidden" : ""}`}>
          <div>
            <label htmlFor={`${uid}-5`} className="block text-xs font-medium text-white mb-2">
              VLAN ID
            </label>
            <input
              id={`${uid}-5`}
              type="number"
              value={formData.vlan_id}
              onChange={(e) => setFormData({ ...formData, vlan_id: e.target.value })}
              className=""
              placeholder="Optional"
            />
          </div>
          <div>
            <label htmlFor={`${uid}-6`} className="block text-xs font-medium text-white mb-2">
              MTU
            </label>
            <input
              id={`${uid}-6`}
              type="number"
              value={formData.mtu}
              onChange={(e) => setFormData({ ...formData, mtu: e.target.value })}
              className=""
              placeholder="1500"
            />
          </div>
        </div>

        {isNode ? (
          <div>
            <span className="block text-xs font-medium text-white mb-2">CPU</span>
            <p className="text-sm text-gray-300">
              {[host.cpu_mfg, host.cpu_arch].filter(Boolean).join(" ") || "not reported yet"}
            </p>
            {host.cpu_features && host.cpu_features.length > 0 && (
              <p className="text-xs text-gray-400 mt-1 font-mono">{host.cpu_features.join(", ")}</p>
            )}
            <p className="text-xs text-gray-400 mt-1">
              Reported by the node on every patch, so it is not editable here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor={`${uid}-7`} className="block text-xs font-medium text-white mb-2">
                CPU Manufacturer
              </label>
              <select
                id={`${uid}-7`}
                value={formData.cpu_mfg}
                onChange={(e) => setFormData({ ...formData, cpu_mfg: e.target.value })}
                className=""
              >
                <option value="">Select...</option>
                {Object.values(CpuMfg).map((mfg) => (
                  <option key={mfg} value={mfg}>
                    {mfg.charAt(0).toUpperCase() + mfg.slice(1)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`${uid}-8`} className="block text-xs font-medium text-white mb-2">
                CPU Architecture
              </label>
              <select
                id={`${uid}-8`}
                value={formData.cpu_arch}
                onChange={(e) => setFormData({ ...formData, cpu_arch: e.target.value })}
                className=""
              >
                <option value="">Select...</option>
                {Object.values(CpuArch).map((arch) => (
                  <option key={arch} value={arch}>
                    {arch}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <span id={`${uid}-9`} className="block text-xs font-medium text-white mb-2">
                CPU Features
              </span>
              <MultiSelect
                labelId={`${uid}-9`}
                options={Object.values(CpuFeature)}
                selected={formData.cpu_features}
                onChange={(features) => setFormData({ ...formData, cpu_features: features })}
                placeholder="Any"
              />
            </div>
          </div>
        )}

        <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${isNode ? "hidden" : ""}`}>
          <div>
            <label htmlFor={`${uid}-10`} className="block text-xs font-medium text-white mb-2">
              SSH User
            </label>
            <input
              id={`${uid}-10`}
              type="text"
              value={formData.ssh_user}
              onChange={(e) => setFormData({ ...formData, ssh_user: e.target.value })}
              className=""
              placeholder="root"
            />
            {host.ssh_key_configured && <p className="text-xs text-green-400 mt-1">SSH key is configured</p>}
          </div>
          <div>
            <label htmlFor={`${uid}-11`} className="block text-xs font-medium text-white mb-2">
              SSH Key
            </label>
            <textarea
              id={`${uid}-11`}
              value={formData.ssh_key}
              onChange={(e) => setFormData({ ...formData, ssh_key: e.target.value })}
              className="min-h-[80px]"
              placeholder="Leave empty to keep current key"
            />
            <p className="text-xs text-gray-400 mt-1">Leave empty to keep current key</p>
          </div>
        </div>

        <div>
          <h4 className="text-sm font-medium text-white mb-2">Load Factors</h4>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label htmlFor={`${uid}-12`} className="block text-xs font-medium text-white mb-2">
                CPU Load (%)
              </label>
              <input
                id={`${uid}-12`}
                type="number"
                step="1"
                min="0"
                max="500"
                value={Math.round(formData.load_cpu * 100)}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    load_cpu: (parseFloat(e.target.value) || 0) / 100,
                  })
                }
                className=""
              />
            </div>
            <div>
              <label htmlFor={`${uid}-13`} className="block text-xs font-medium text-white mb-2">
                Memory Load (%)
              </label>
              <input
                id={`${uid}-13`}
                type="number"
                step="1"
                min="0"
                max="500"
                value={Math.round(formData.load_memory * 100)}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    load_memory: (parseFloat(e.target.value) || 0) / 100,
                  })
                }
                className=""
              />
            </div>
            <div>
              <label htmlFor={`${uid}-14`} className="block text-xs font-medium text-white mb-2">
                Disk Load (%)
              </label>
              <input
                id={`${uid}-14`}
                type="number"
                step="1"
                min="0"
                max="500"
                value={Math.round(formData.load_disk * 100)}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    load_disk: (parseFloat(e.target.value) || 0) / 100,
                  })
                }
                className=""
              />
            </div>
          </div>
        </div>

        <div>
          <label htmlFor={`${uid}-15`} className="block text-xs font-medium text-white mb-2">
            Sunset Date
          </label>
          <input
            id={`${uid}-15`}
            type="date"
            value={formData.sunset_date}
            onChange={(e) => setFormData({ ...formData, sunset_date: e.target.value })}
            className=""
          />
          <p className="mt-1 text-xs text-slate-400">
            Decommission date. Setting it disables the host for new VMs; existing VMs keep running and can renew only up
            to this date. Clear to un-sunset (re-enable the host explicitly).
          </p>
        </div>

        <div className="flex items-center">
          <input
            type="checkbox"
            id="enabled-edit"
            checked={formData.enabled}
            onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
            className=""
          />
          <label htmlFor="enabled-edit" className="ml-2 text-xs text-white">
            Host Enabled
          </label>
        </div>

        <div className="flex justify-end space-x-3 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? "Updating..." : "Update Host"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// Import VM Modal Component
function ImportVmModal({
  isOpen,
  onClose,
  host,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  host: AdminHostInfo;
  onSuccess: () => void;
}) {
  const uid = useId();
  const adminApi = useAdminApi();
  const { success, error } = useToast();
  const [loading, setLoading] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [unmanaged, setUnmanaged] = useState<AdminUnmanagedVm[] | null>(null);
  const [users, setUsers] = useState<AdminUserInfo[]>([]);
  const [selectedVmId, setSelectedVmId] = useState<number | null>(null);
  const [userId, setUserId] = useState("");
  const [reason, setReason] = useState("");

  const openHostId = isOpen ? host.id : null;

  useEffect(() => {
    if (!isOpen) return;
    adminApi
      .getUsers({ limit: 1000 })
      .then((res) => setUsers(res.data))
      .catch((err) => console.error("Failed to load users:", err));
  }, [isOpen, adminApi]);

  useEffect(() => {
    if (openHostId !== null) {
      setUnmanaged(null);
      setSelectedVmId(null);
      setUserId("");
      setReason("");
      setDiscoverError(null);
    }
  }, [openHostId]);

  const discover = async () => {
    setDiscovering(true);
    setDiscoverError(null);
    try {
      const vms = await adminApi.getUnmanagedVms(host.id);
      setUnmanaged(vms);
    } catch (err) {
      setDiscoverError(err instanceof Error ? err.message : "Failed to discover unmanaged VMs");
    } finally {
      setDiscovering(false);
    }
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedVmId == null || !userId) return;
    setLoading(true);
    try {
      const res = await adminApi.importVm(host.id, {
        host_vm_id: selectedVmId,
        user_id: parseInt(userId, 10),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      success(`VM import job dispatched (Job ID: ${res.job_id}). Follow progress in Job History.`);
      onSuccess();
      onClose();
    } catch (err) {
      error(err instanceof Error ? err.message : "Failed to import VM");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Import VMs — ${host.name}`} size="2xl">
      <div className="space-y-4">
        <p className="text-sm text-gray-400">
          Discover VMs running on this host that are not tracked in the database and import one, assigning it to a user.
          Billing uses the region's custom pricing (required). Discovery dispatches a worker job and may take up to
          ~30s. Proxmox hosts only.
        </p>

        {!unmanaged && (
          <div className="flex items-center gap-3">
            <Button onClick={discover} disabled={discovering}>
              {discovering ? "Discovering..." : "Discover Unmanaged VMs"}
            </Button>
            {discoverError && <span className="text-sm text-red-400">{discoverError}</span>}
          </div>
        )}

        {unmanaged && unmanaged.length === 0 && (
          <div className="rounded-md border border-gray-700 bg-gray-800 p-4 text-sm text-gray-300">
            No unmanaged VMs found on this host.
            <button type="button" onClick={discover} className="ml-2 text-blue-400 hover:underline">
              Retry
            </button>
          </div>
        )}

        {unmanaged && unmanaged.length > 0 && (
          <form onSubmit={handleImport} className="space-y-4">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span id={`${uid}-1`} className="block text-xs font-medium text-white">
                  Select VM to import *
                </span>
                <button type="button" onClick={discover} className="text-xs text-blue-400 hover:underline">
                  {discovering ? "Refreshing..." : "Refresh"}
                </button>
              </div>
              <div
                role="radiogroup"
                aria-labelledby={`${uid}-1`}
                className="max-h-64 overflow-y-auto rounded-md border border-gray-700"
              >
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-gray-800 text-left text-xs uppercase tracking-wider text-gray-400">
                    <tr>
                      <th className="px-2 py-1.5"></th>
                      <th className="px-2 py-1.5">VM ID</th>
                      <th className="px-2 py-1.5">DB ID</th>
                      <th className="px-2 py-1.5">Name</th>
                      <th className="px-2 py-1.5">CPU</th>
                      <th className="px-2 py-1.5">RAM</th>
                      <th className="px-2 py-1.5">Disk</th>
                      <th className="px-2 py-1.5">State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800">
                    {unmanaged.map((vm) => (
                      <tr
                        key={vm.host_vm_id}
                        className={`cursor-pointer hover:bg-gray-800 ${
                          selectedVmId === vm.host_vm_id ? "bg-blue-900/40" : ""
                        }`}
                        onClick={() => setSelectedVmId(vm.host_vm_id)}
                      >
                        <td className="px-2 py-1.5">
                          <input
                            type="radio"
                            name="unmanaged-vm"
                            checked={selectedVmId === vm.host_vm_id}
                            onChange={() => setSelectedVmId(vm.host_vm_id)}
                          />
                        </td>
                        <td className="px-2 py-1.5 font-mono text-white">{vm.host_vm_id}</td>
                        <td className="px-2 py-1.5 font-mono text-gray-400">{vm.mapped_vm_id ?? "—"}</td>
                        <td className="px-2 py-1.5 text-gray-300">{vm.name ?? "—"}</td>
                        <td className="px-2 py-1.5 text-gray-300">{vm.cpu}</td>
                        <td className="px-2 py-1.5 text-gray-300">{formatBytes(vm.memory)}</td>
                        <td className="px-2 py-1.5 text-gray-300">{formatBytes(vm.disk_size)}</td>
                        <td className="px-2 py-1.5">
                          <span
                            className={`inline-flex rounded px-1.5 py-0.5 text-xs font-medium ${
                              vm.running ? "bg-green-900 text-green-300" : "bg-gray-700 text-gray-400"
                            }`}
                          >
                            {vm.running ? "running" : "stopped"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <label htmlFor={`${uid}-2`} className="mb-2 block text-xs font-medium text-white">
                <UserIcon className="mr-2 inline h-4 w-4" />
                Assign to User *
              </label>
              <select id={`${uid}-2`} value={userId} onChange={(e) => setUserId(e.target.value)} required>
                <option value="">Select a user...</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.email || `${user.pubkey.slice(0, 16)}...`} (ID: {user.id})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${uid}-3`} className="mb-2 block text-xs font-medium text-white">
                Reason (optional)
              </label>
              <input
                id={`${uid}-3`}
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Recorded in VM history metadata"
              />
            </div>

            <div className="flex justify-end space-x-3 pt-2">
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={loading || selectedVmId == null || !userId}>
                {loading ? "Importing..." : "Import VM"}
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
