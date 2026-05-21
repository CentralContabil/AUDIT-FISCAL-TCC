import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  Calculator,
  XCircle,
  FileWarning,
  FileText,
  ClipboardList,
  ArrowLeftRight,
  Wallet,
  Mail,
  LineChart,
} from "lucide-react";

export type GrupoId =
  | "visao_geral"
  | "apuracao_icms"
  | "cancelamentos"
  | "omissoes"
  | "cadastros"
  | "operacoes"
  | "creditos"
  | "eventos"
  | "analiticas"
  | "relatorio";

export interface GrupoDef {
  id: GrupoId;
  label: string;
  short: string;
  icon: LucideIcon;
  description: string;
  color: string;
}

export const GRUPOS: GrupoDef[] = [
  {
    id: "visao_geral",
    label: "Visão Geral",
    short: "Visão Geral",
    icon: BarChart3,
    description: "Resumo consolidado, severidades e top divergências",
    color: "#a5b4fc",
  },
  {
    id: "apuracao_icms",
    label: "Apuração ICMS",
    short: "Apuração",
    icon: Calculator,
    description: "Recálculo do E110/E210, saldo declarado vs calculado",
    color: "#fda4af",
  },
  {
    id: "cancelamentos",
    label: "Cancelamentos",
    short: "Cancelamentos",
    icon: XCircle,
    description: "Notas com status SPED/XML divergentes",
    color: "#fbbf24",
  },
  {
    id: "omissoes",
    label: "Omissões",
    short: "Omissões",
    icon: FileWarning,
    description: "XML sem SPED e SPED sem XML",
    color: "#86efac",
  },
  {
    id: "cadastros",
    label: "Cadastros",
    short: "Cadastros",
    icon: ClipboardList,
    description: "NCM, CST/CRT e participantes (0150 / 0200)",
    color: "#7dd3fc",
  },
  {
    id: "operacoes",
    label: "Operações",
    short: "Operações",
    icon: ArrowLeftRight,
    description: "CFOP, alíquotas, ST, suspensão/diferimento",
    color: "#c084fc",
  },
  {
    id: "creditos",
    label: "Créditos",
    short: "Créditos",
    icon: Wallet,
    description: "Crédito Simples Nacional e uso/consumo",
    color: "#34d399",
  },
  {
    id: "eventos",
    label: "Eventos",
    short: "Eventos",
    icon: Mail,
    description: "CCe, manifestação do destinatário, 9900",
    color: "#f9a8d4",
  },
  {
    id: "analiticas",
    label: "Analíticas",
    short: "Analíticas",
    icon: LineChart,
    description: "Top fornecedores, ranking CFOP, composição tributária",
    color: "#fde68a",
  },
  {
    id: "relatorio",
    label: "Relatório",
    short: "Relatório",
    icon: FileText,
    description: "Consolidado executivo e exportação PDF",
    color: "#c4b5fd",
  },
];

export function getGrupo(id: GrupoId): GrupoDef {
  const g = GRUPOS.find((x) => x.id === id);
  if (!g) throw new Error(`Grupo desconhecido: ${id}`);
  return g;
}

// Classifica um finding em um grupo, combinando categoria + registro + campo.
// Mapping baseado nas funções fn_validate_, detect_ e fn_recalculate_ do banco.
export function grupoDoFinding(
  categoria: string | null | undefined,
  registro?: string | null,
  campo?: string | null,
): GrupoId {
  const c = (categoria ?? "").toLowerCase();
  const r = (registro ?? "").toUpperCase();
  const f = (campo ?? "").toLowerCase();

  // Apuração ICMS
  if (c === "valor" || c.startsWith("apuracao") || r === "E110" || r === "E210") {
    return "apuracao_icms";
  }

  // Cancelamentos
  if (c.includes("cancel")) return "cancelamentos";

  // Omissões
  if (c.includes("omiss") || c === "xml_nao_escriturado" || c === "documento_ausente") {
    return "omissoes";
  }

  // Cadastros
  if (c === "ncm" || r === "0200") return "cadastros";
  if (r === "0150" || f.includes("cnpj") || f.includes("cpf")) return "cadastros";

  // Créditos
  if (c.startsWith("credito")) return "creditos";

  // Eventos
  if (c === "cce" || c.includes("manifesta") || c === "evento" || r === "9900") {
    return "eventos";
  }

  // Operações (CFOP, CST/CRT, alíquotas, ST, suspensão, diferimento)
  if (
    c === "cfop" || c === "cst" || c === "aliquota" || c === "st" ||
    c === "suspensao" || c === "diferimento" ||
    r === "C170" || r === "C190" || r === "C100" || r.startsWith("XML")
  ) {
    return "operacoes";
  }

  // Fallback: cai em Operações (categoria "outros" muitas vezes vem de V15/V18 sobre XMLs)
  return "operacoes";
}

/** Lista de categorias que pertencem a um grupo — usado para queries diretas */
export const CATEGORIAS_POR_GRUPO: Record<GrupoId, string[]> = {
  visao_geral: [],
  apuracao_icms: ["valor", "apuracao_divergente", "apuracao_ausente"],
  cancelamentos: ["cancelamento_irregular"],
  omissoes: ["omissao", "xml_nao_escriturado", "documento_ausente"],
  cadastros: ["ncm", "outros"], // outros + registro=0150 também cai aqui via grupoDoFinding
  operacoes: ["cfop", "cst", "aliquota", "st", "suspensao", "diferimento"],
  creditos: ["credito_simples_divergente", "credito_uso_consumo", "credito_sn_revisao", "credito_indevido"],
  eventos: ["cce", "manifestacao", "evento"],
  analiticas: [],
  relatorio: [],
};
