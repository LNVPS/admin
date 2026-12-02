export const auditEntriesSample = {
  data: [
    {
      id: 11,
      created: 1735689600,
      actor_type: "user",
      actor_id: 42,
      auth_method: "nip98",
      credential_id: null,
      ip: "203.0.113.7",
      user_agent: "test-agent",
      action: "vm.delete",
      target_type: "vm",
      target_id: "777",
      before_summary: "state running",
      after_summary: "deleted",
      request_id: "req-abc-1",
      prev_hash: "00",
      hash: "aa",
    },
    {
      id: 12,
      created: 1735689700,
      actor_type: "system",
      actor_id: null,
      auth_method: "internal",
      credential_id: null,
      ip: null,
      user_agent: null,
      action: "host.update",
      target_type: "host",
      target_id: "3",
      before_summary: null,
      after_summary: "enabled",
      request_id: "req-abc-2",
      prev_hash: "aa",
      hash: "bb",
    },
  ],
  total: 2,
  limit: 50,
  offset: 0,
};

export const auditEmptySample = { data: [], total: 0, limit: 50, offset: 0 };

export const auditVerifyOk = { data: { ok: true, entries: 2, head_hash: "bbccdd", error: null } };

export const auditVerifyBroken = {
  data: { ok: false, entries: 2, head_hash: null, error: "hash mismatch at entry 12" },
};
