import { ClipboardDocumentListIcon } from "@heroicons/react/24/outline";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/Button";
import { PaginatedTable } from "../components/PaginatedTable";
import { Pill } from "../components/Pill";
import { StatsHeader } from "../components/StatsHeader";
import { useAdminApi } from "../hooks/useAdminApi";
import type { AdminAuditEntry, AdminAuditVerifyResult } from "../lib/api";

const DAY_SECONDS = 86399;

function dayStart(value: string): number | undefined {
  if (value === "") return undefined;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isNaN(ms) ? undefined : ms / 1000;
}

function dayEnd(value: string): number | undefined {
  const start = dayStart(value);
  return start === undefined ? undefined : start + DAY_SECONDS;
}

function textOrUndefined(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function numberOrUndefined(value: string): number | undefined {
  const trimmed = value.trim();
  if (trimmed === "") return undefined;
  const parsed = Number(trimmed);
  return Number.isNaN(parsed) ? undefined : parsed;
}

function Summary({ value }: { value: string | null }) {
  if (!value) return <span className="text-slate-500">none</span>;
  return (
    <div className="max-w-[16rem] truncate text-slate-300" title={value}>
      {value}
    </div>
  );
}

export function AuditLogPage() {
  const adminApi = useAdminApi();
  const [action, setAction] = useState("");
  const [targetType, setTargetType] = useState("");
  const [targetId, setTargetId] = useState("");
  const [actorId, setActorId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<AdminAuditVerifyResult | null>(null);
  const [verifyFailure, setVerifyFailure] = useState<string | null>(null);

  const actionFilter = textOrUndefined(action);
  const targetTypeFilter = textOrUndefined(targetType);
  const targetIdFilter = textOrUndefined(targetId);
  const actorIdFilter = numberOrUndefined(actorId);
  const since = dayStart(from);
  const until = dayEnd(to);

  const handleVerify = async () => {
    setVerifying(true);
    setVerifyResult(null);
    setVerifyFailure(null);
    try {
      setVerifyResult(await adminApi.verifyAuditLog());
    } catch (error) {
      setVerifyFailure(error instanceof Error ? error.message : "Verification failed");
    } finally {
      setVerifying(false);
    }
  };

  const renderHeader = () => (
    <>
      <th>Time</th>
      <th>Actor</th>
      <th>Action</th>
      <th>Target</th>
      <th>Before</th>
      <th>After</th>
      <th>Request</th>
    </>
  );

  const renderRow = (e: AdminAuditEntry) => (
    <tr key={e.id}>
      <td className="align-top whitespace-nowrap text-slate-300">{new Date(e.created * 1000).toLocaleString()}</td>
      <td className="align-top whitespace-nowrap">
        <span className="text-slate-400">{e.actor_type}</span>{" "}
        {e.actor_id != null &&
          (e.actor_type === "user" ? (
            <Link to={`/users/${e.actor_id}`} className="text-blue-400 hover:underline">
              #{e.actor_id}
            </Link>
          ) : (
            <span className="text-slate-200">#{e.actor_id}</span>
          ))}
      </td>
      <td className="align-top whitespace-nowrap">
        <Pill variant="primary">{e.action}</Pill>
      </td>
      <td className="align-top whitespace-nowrap">
        <span className="text-slate-400">{e.target_type ?? "none"}</span>{" "}
        {e.target_id && <span className="text-slate-200">{e.target_id}</span>}
      </td>
      <td className="align-top">
        <Summary value={e.before_summary} />
      </td>
      <td className="align-top">
        <Summary value={e.after_summary} />
      </td>
      <td className="align-top whitespace-nowrap font-mono text-xs text-slate-400">{e.request_id ?? ""}</td>
    </tr>
  );

  const renderVerify = () => {
    if (verifyFailure) return <p className="text-sm text-red-400">{verifyFailure}</p>;
    if (!verifyResult) return null;
    if (verifyResult.ok) {
      return (
        <p className="break-all text-sm text-green-400">
          Chain verified: {verifyResult.entries} entries, head {verifyResult.head_hash}
        </p>
      );
    }
    return (
      <p className="break-all text-sm text-red-400">
        Chain broken: {verifyResult.error ?? "unknown error"} ({verifyResult.entries} entries checked)
      </p>
    );
  };

  const toolbar = (
    <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-700 bg-slate-800 p-4 sm:grid-cols-2 lg:grid-cols-6">
      <div>
        <label htmlFor="audit-action" className="mb-1 block text-xs font-medium text-slate-300">
          Action
        </label>
        <input id="audit-action" type="text" value={action} onChange={(e) => setAction(e.target.value)} />
      </div>
      <div>
        <label htmlFor="audit-target-type" className="mb-1 block text-xs font-medium text-slate-300">
          Target type
        </label>
        <input id="audit-target-type" type="text" value={targetType} onChange={(e) => setTargetType(e.target.value)} />
      </div>
      <div>
        <label htmlFor="audit-target-id" className="mb-1 block text-xs font-medium text-slate-300">
          Target ID
        </label>
        <input id="audit-target-id" type="text" value={targetId} onChange={(e) => setTargetId(e.target.value)} />
      </div>
      <div>
        <label htmlFor="audit-actor-id" className="mb-1 block text-xs font-medium text-slate-300">
          Actor ID
        </label>
        <input id="audit-actor-id" type="number" value={actorId} onChange={(e) => setActorId(e.target.value)} />
      </div>
      <div>
        <label htmlFor="audit-from" className="mb-1 block text-xs font-medium text-slate-300">
          From
        </label>
        <input id="audit-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
      </div>
      <div>
        <label htmlFor="audit-to" className="mb-1 block text-xs font-medium text-slate-300">
          To
        </label>
        <input id="audit-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ClipboardDocumentListIcon className="h-7 w-7 text-blue-500" />
          <div>
            <h1 className="text-2xl font-bold text-white">Audit Log</h1>
            <p className="text-sm text-slate-400">Every admin action, chained by hash so tampering shows.</p>
          </div>
        </div>
        <Button onClick={handleVerify} disabled={verifying}>
          {verifying ? "Verifying..." : "Verify chain"}
        </Button>
      </div>
      {renderVerify()}

      <PaginatedTable
        apiCall={(params) =>
          adminApi.getAuditLog({
            ...params,
            action: actionFilter,
            target_type: targetTypeFilter,
            target_id: targetIdFilter,
            actor_id: actorIdFilter,
            since,
            until,
          })
        }
        renderHeader={renderHeader}
        renderRow={renderRow}
        renderEmptyState={() => <div className="py-8 text-center text-slate-400">No audit log entries</div>}
        calculateStats={(_items, total) => <StatsHeader stats={[{ label: "Entries", value: total }]} />}
        toolbar={toolbar}
        dependencies={[actionFilter, targetTypeFilter, targetIdFilter, actorIdFilter, since, until]}
        itemsPerPage={50}
        minWidth="1000px"
        errorAction="load the audit log"
        loadingMessage="Loading audit log..."
      />
    </div>
  );
}
