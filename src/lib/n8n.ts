import { db, supabase } from "./supabase";

const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL ??
  "https://vdjdcoybbqvodrlnjofz.supabase.co";

const N8N_PROXY_URL = `${SUPABASE_URL}/functions/v1/n8n-proxy`;

// O contrato da edge function n8n-proxy v11 é:
//   POST { action: "process_job" | "reprocess_job", job_id: uuid }
// Resposta é 202 async (despacha e volta) — o pipeline real demora 1-15min no n8n.
// O frontend precisa polar audit_fiscal.jobs.status pra detectar conclusão.

export type AuditAction = "process_job" | "reprocess_job";

export interface DispatchResult {
  ok: boolean;
  dispatched: boolean;
  mode?: "sync" | "async";
  action: AuditAction;
  function_name?: string;
  job_id: string;
  tool_call_id?: string;
  n8n_status?: number;
  error?: string;
  requested_at?: string;
}

export async function dispatchAudit(
  action: AuditAction,
  jobId: string,
): Promise<DispatchResult> {
  const session = await supabase.auth.getSession();
  const token = session.data.session?.access_token;
  if (!token) {
    throw new Error("Sem sessão ativa — faça login novamente.");
  }
  const resp = await fetch(N8N_PROXY_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ action, job_id: jobId }),
  });
  const data = (await resp.json().catch(() => ({}))) as DispatchResult;
  if (!resp.ok || !data.dispatched) {
    throw new Error(data.error || `Despacho falhou: HTTP ${resp.status}`);
  }
  return data;
}

export interface PollResult {
  status: string;
  qtd_xmls: number | null;
  qtd_registros: number | null;
  qtd_findings: number | null;
  last_run?: {
    ok?: boolean;
    duration_ms?: number;
    total_findings?: number;
    error?: string;
    failed_stage?: string;
  } | null;
}

/**
 * Faz polling do status do job até virar analyzed/failed ou estourar timeout.
 * Default: 15min de timeout total, intervalo de 3s entre polls.
 */
export async function pollJobUntilDone(
  jobId: string,
  opts: {
    intervalMs?: number;
    timeoutMs?: number;
    onProgress?: (r: PollResult) => void;
  } = {},
): Promise<PollResult> {
  const interval = opts.intervalMs ?? 3000;
  const timeout = opts.timeoutMs ?? 15 * 60 * 1000;
  const deadline = Date.now() + timeout;

  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, interval));
    const { data, error } = await db()
      .from("jobs")
      .select("status, qtd_xmls, qtd_registros, qtd_findings, metadata")
      .eq("id", jobId)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("Job não encontrado");

    const row = data as {
      status: string;
      qtd_xmls: number | null;
      qtd_registros: number | null;
      qtd_findings: number | null;
      metadata?: { last_run?: PollResult["last_run"] } | null;
    };
    const result: PollResult = {
      status: row.status,
      qtd_xmls: row.qtd_xmls,
      qtd_registros: row.qtd_registros,
      qtd_findings: row.qtd_findings,
      last_run: row.metadata?.last_run ?? null,
    };
    opts.onProgress?.(result);

    if (row.status === "analyzed" || row.status === "archived") {
      return result;
    }
    if (row.status === "failed") {
      const errMsg =
        result.last_run?.error ||
        `Pipeline falhou (stage: ${result.last_run?.failed_stage ?? "desconhecido"})`;
      throw new Error(errMsg);
    }
    // Continua polling para status: pending, processing, parsed
  }
  throw new Error(`Auditoria não concluiu em ${Math.round(timeout / 1000)}s`);
}
