import { supabaseAdmin } from "./supabase-server";

interface AuditActor {
  id: string;
}

interface AuditEntry {
  actor: AuditActor;
  action: string;
  targetTable: string;
  targetId: string;
  oldData?: unknown;
  newData?: unknown;
  request?: Request;
}

function safeJson(value: unknown): unknown {
  if (value === undefined) return null;
  return value;
}

export async function logAudit(entry: AuditEntry): Promise<void> {
  try {
    const admin = supabaseAdmin();
    const { error } = await admin.from("audit_logs").insert({
      actor_id: entry.actor.id,
      action: entry.action,
      target_table: entry.targetTable,
      target_id: entry.targetId,
      old_data: safeJson(entry.oldData),
      new_data: safeJson(entry.newData),
      ip_address: null,
      user_agent: entry.request?.headers.get("user-agent")?.slice(0, 300) ?? null,
    });
    if (error) console.error("[audit] failed to write audit log:", entry.action, error.message);
  } catch (reason) {
    // Audit logging must never fail an administrative operation, but it must leave a trace.
    console.error("[audit] unexpected error while writing audit log:", entry.action, reason);
  }
}
