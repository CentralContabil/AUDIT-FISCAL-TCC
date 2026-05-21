export function onlyDigits(v: string): string {
  return (v ?? "").replace(/\D+/g, "");
}

export function formatCnpj(cnpj: string): string {
  const d = onlyDigits(cnpj).padStart(14, "0").slice(0, 14);
  if (d.length !== 14) return cnpj;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12, 14)}`;
}

export function maskCnpjInput(v: string): string {
  const d = onlyDigits(v).slice(0, 14);
  let out = d;
  if (d.length > 2) out = `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length > 5) out = `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length > 8) out = `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  if (d.length > 12)
    out = `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12, 14)}`;
  return out;
}

export const fmtBRL = (v: number | null | undefined): string =>
  (v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const fmtCNPJ = (cnpj: string): string =>
  (cnpj ?? "").replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");

export const fmtChaveNFe = (chave: string | null): string =>
  chave ? chave.replace(/(\d{4})/g, "$1 ").trim() : "—";

export function formatBRL(v: number | string | null | undefined): string {
  const n = typeof v === "string" ? Number(v) : (v ?? 0);
  if (!Number.isFinite(n)) return "R$ 0,00";
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function friendlyError(err: unknown): string {
  const msg = (err as { message?: string })?.message ?? String(err ?? "");
  const lower = msg.toLowerCase();
  if (lower.includes("invalid login") || lower.includes("invalid_credentials"))
    return "Email ou senha inválidos.";
  if (lower.includes("row-level security") || lower.includes("policy") || lower.includes("permission"))
    return "Você não tem permissão para esta ação.";
  if (lower.includes("duplicate") || lower.includes("already exists"))
    return "Esse registro já existe.";
  if (lower.includes("the resource already exists")) return "Arquivo já enviado.";
  if (lower.includes("network") || lower.includes("fetch")) return "Falha de conexão, tente novamente.";
  if (lower.includes("jwt") || lower.includes("expired")) return "Sessão expirada. Faça login novamente.";
  return msg || "Ocorreu um erro inesperado.";
}

export const UF_LIST = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO",
  "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI",
  "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

export type JobStatus =
  | "pending"
  | "processing"
  | "parsed"
  | "analyzed"
  | "failed"
  | "archived";

export function statusLabel(s: string): string {
  const map: Record<string, string> = {
    pending: "Pendente",
    processing: "Processando",
    parsed: "Parseado",
    analyzed: "Analisado",
    failed: "Falhou",
    archived: "Arquivado",
  };
  return map[s] ?? s;
}

export function statusBadgeClass(s: string): string {
  switch (s) {
    case "pending":
      return "bg-slate-700 text-slate-200 hover:bg-slate-700";
    case "processing":
    case "parsed":
      return "bg-blue-600 text-white hover:bg-blue-600";
    case "analyzed":
      return "bg-emerald-600 text-white hover:bg-emerald-600";
    case "failed":
      return "bg-red-600 text-white hover:bg-red-600";
    case "archived":
      return "bg-slate-800 text-slate-400 hover:bg-slate-800";
    default:
      return "bg-slate-700 text-slate-200";
  }
}
