import ExcelJS from "exceljs";
import { format } from "date-fns";
import type { Finding, FindingStatus, Severidade } from "@/types/audit-report";
import type {
  ApuracaoE110Calc,
  CancXmlVigente,
  CoberturaXmls,
  CreditoSimplesDivergente,
  JobResumo,
  RankingCfop,
  SpedSemXml,
  TopFornecedor,
  XmlEvento,
  XmlSemSped,
} from "./queries";
import { formatCnpj } from "./format";
import { GRUPOS, grupoDoFinding, type GrupoId } from "./grupos";

// ============================================================================
// Constantes de formatação
// ============================================================================
const HEADER_ROW_HEIGHT = 30;
const DATA_ROW_HEIGHT = 20;

const BORDER_COLOR = "FFCECECE";
const HEADER_FILL = "FFF8F9FA"; // cinza muito claro pra destacar header
const ALT_FILL = "FFFBFBFB"; // alternating row, sutil

const FONT_FAMILY = "Calibri";

const SEV_FILL: Record<Severidade, string> = {
  CRITICA: "FFFECACA", // red-200
  ALTA: "FFFED7AA", // orange-200
  MEDIA: "FFFEF3C7", // amber-200
  BAIXA: "FFDBEAFE", // blue-200
  INFO: "FFE5E7EB", // slate-200
};

const SEV_TEXT: Record<Severidade, string> = {
  CRITICA: "FF991B1B",
  ALTA: "FF9A3412",
  MEDIA: "FF78350F",
  BAIXA: "FF1E40AF",
  INFO: "FF334155",
};

const SEV_LABEL: Record<Severidade, string> = {
  CRITICA: "Crítica",
  ALTA: "Alta",
  MEDIA: "Média",
  BAIXA: "Baixa",
  INFO: "Info",
};

const SEV_RANK: Record<Severidade, number> = {
  CRITICA: 0,
  ALTA: 1,
  MEDIA: 2,
  BAIXA: 3,
  INFO: 4,
};

// Estilo pastel para coluna Status (combina com FindingStatusBadge da UI)
const STATUS_FILL: Record<FindingStatus, string> = {
  aberto: "FFE2E8F0",      // slate-200
  em_revisao: "FFFEF3C7",  // amber-100
  aceito: "FFFECACA",      // rose/red-100 (apontamento confirmado = vermelho suave)
  contestado: "FFFED7AA",  // orange-100
  corrigido: "FFDBEAFE",   // blue-100
  dispensado: "FFD1FAE5",  // emerald-100 (falso positivo = verde)
};
const STATUS_TEXT: Record<FindingStatus, string> = {
  aberto: "FF334155",
  em_revisao: "FF78350F",
  aceito: "FF991B1B",
  contestado: "FF9A3412",
  corrigido: "FF1E40AF",
  dispensado: "FF065F46",
};
const STATUS_LABEL: Record<FindingStatus, string> = {
  aberto: "Aberto",
  em_revisao: "Em revisão",
  aceito: "Aceito",
  contestado: "Contestado",
  corrigido: "Corrigido",
  dispensado: "Dispensado",
};
const STATUS_ORDER: FindingStatus[] = [
  "aberto",
  "em_revisao",
  "aceito",
  "contestado",
  "corrigido",
  "dispensado",
];

const EVENTO_LABEL: Record<string, string> = {
  cancelamento: "Cancelamento",
  cce: "Carta de Correção",
  manifestacao_ciencia: "Manif. Ciência",
  manifestacao_confirmada: "Manif. Confirmada",
  manifestacao_desconhecida: "Manif. Desconhecida",
  manifestacao_nao_realizada: "Manif. Não Realizada",
  epec: "EPEC",
  outro: "Outro",
};

// ============================================================================
// Helpers de estilo
// ============================================================================
function thinBorder(): ExcelJS.Borders {
  const side: Partial<ExcelJS.Border> = {
    style: "thin",
    color: { argb: BORDER_COLOR },
  };
  return {
    top: side,
    left: side,
    bottom: side,
    right: side,
    diagonal: { up: false, down: false, style: undefined },
  } as ExcelJS.Borders;
}

function applyStandardSheetStyle(
  ws: ExcelJS.Worksheet,
  opts: { autoFilter?: boolean; freezeHeader?: boolean } = {},
): void {
  const { autoFilter = true, freezeHeader = true } = opts;
  const border = thinBorder();

  // Gridlines off + freeze header
  ws.views = [
    {
      showGridLines: false,
      state: freezeHeader ? "frozen" : "normal",
      ySplit: freezeHeader ? 1 : 0,
    },
  ];

  // Header: row 1
  const header = ws.getRow(1);
  header.height = HEADER_ROW_HEIGHT;
  header.font = { name: FONT_FAMILY, bold: true, size: 11, color: { argb: "FF1E293B" } };
  header.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  header.eachCell((cell) => {
    cell.border = border;
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
  });
  header.commit();

  // Data rows: 2..rowCount
  for (let i = 2; i <= ws.rowCount; i++) {
    const row = ws.getRow(i);
    row.height = DATA_ROW_HEIGHT;
    row.font = { name: FONT_FAMILY, size: 10, color: { argb: "FF1E293B" } };
    if (i % 2 === 0) {
      // zebra sutil pra ajudar leitura
    }
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.border = border;
      if (cell.alignment == null) {
        cell.alignment = { vertical: "middle" };
      } else {
        cell.alignment = { ...cell.alignment, vertical: cell.alignment.vertical ?? "middle" };
      }
    });
    row.commit();
  }

  // Auto-filter na header
  if (autoFilter && ws.rowCount > 1) {
    ws.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: ws.rowCount, column: ws.columnCount },
    };
  }
}

function setSheetTabColor(ws: ExcelJS.Worksheet, argb: string): void {
  ws.properties.tabColor = { argb };
}

const COL_BRL = "R$ #,##0.00;[Red]-R$ #,##0.00";
const COL_INT = "#,##0";
const COL_DATE = "dd/mm/yyyy";
const COL_DATETIME = "dd/mm/yyyy hh:mm";

// ============================================================================
// Aba: Resumo
// ============================================================================
function buildResumoSheet(
  wb: ExcelJS.Workbook,
  resumo: JobResumo,
  findings: Finding[],
  apuracao: ApuracaoE110Calc | null,
  cobertura: CoberturaXmls | null,
): void {
  const ws = wb.addWorksheet("Resumo", { views: [{ showGridLines: false }] });
  setSheetTabColor(ws, "FFA5B4FC");

  // Título principal
  ws.mergeCells("A1:D2");
  const title = ws.getCell("A1");
  title.value = "Auditoria Fiscal — Resumo Executivo";
  title.font = { name: FONT_FAMILY, bold: true, size: 16, color: { argb: "FF1E293B" } };
  title.alignment = { vertical: "middle", horizontal: "left" };
  ws.getRow(1).height = 28;
  ws.getRow(2).height = 8;

  // Subtítulo
  ws.mergeCells("A3:D3");
  const sub = ws.getCell("A3");
  sub.value = `Gerado em ${format(new Date(), "dd/MM/yyyy 'às' HH:mm")}`;
  sub.font = { name: FONT_FAMILY, italic: true, size: 9, color: { argb: "FF64748B" } };

  // Bloco identificação
  let r = 5;
  const ident: [string, string | number][] = [
    ["Razão Social", resumo.razao_social ?? "—"],
    ["CNPJ", formatCnpj(resumo.cnpj ?? "")],
    ["UF", resumo.uf ?? "—"],
    ["Período", `${resumo.periodo_ini} a ${resumo.periodo_fim}`],
    ["Status", resumo.status],
    ["XMLs processados", resumo.xmls_processados ?? 0],
    ["Registros SPED", resumo.sped_registros ?? 0],
    ["Notas C100", resumo.notas_c100 ?? 0],
    ["Itens C170", resumo.itens_c170 ?? 0],
  ];
  if (cobertura && cobertura.qtd_docs_sped > 0) {
    ident.push([
      "Cobertura de XMLs",
      `${cobertura.pct.toFixed(0)}% (${cobertura.qtd_xmls} XMLs / ${cobertura.qtd_docs_sped} documentos SPED · ${cobertura.qtd_c100} NFe + ${cobertura.qtd_d100} CT-e)`,
    ]);
  }
  for (const [label, value] of ident) {
    ws.getCell(`A${r}`).value = label;
    ws.getCell(`A${r}`).font = { name: FONT_FAMILY, bold: true, size: 10, color: { argb: "FF64748B" } };
    ws.getCell(`A${r}`).alignment = { vertical: "middle", horizontal: "left" };
    ws.getCell(`B${r}`).value = value;
    ws.getCell(`B${r}`).font = { name: FONT_FAMILY, size: 11, color: { argb: "FF1E293B" } };
    ws.getCell(`B${r}`).alignment = { vertical: "middle", horizontal: "left" };
    ws.getRow(r).height = 20;
    r++;
  }

  r += 2;

  // Severidades
  ws.getCell(`A${r}`).value = "Distribuição por severidade";
  ws.getCell(`A${r}`).font = { name: FONT_FAMILY, bold: true, size: 12 };
  ws.getRow(r).height = 24;
  r++;

  const sevHeaderRow = r;
  const sevHeaders = ["Severidade", "Quantidade", "Impacto (R$)"];
  sevHeaders.forEach((h, i) => {
    const cell = ws.getCell(r, i + 1);
    cell.value = h;
    cell.font = { name: FONT_FAMILY, bold: true, size: 11 };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
    cell.border = thinBorder();
  });
  ws.getRow(r).height = HEADER_ROW_HEIGHT;
  r++;

  const sevAgg: Record<Severidade, { qtd: number; impacto: number }> = {
    CRITICA: { qtd: 0, impacto: 0 },
    ALTA: { qtd: 0, impacto: 0 },
    MEDIA: { qtd: 0, impacto: 0 },
    BAIXA: { qtd: 0, impacto: 0 },
    INFO: { qtd: 0, impacto: 0 },
  };
  for (const f of findings) {
    const s = (f.severidade ?? "INFO") as Severidade;
    if (sevAgg[s]) {
      sevAgg[s].qtd += 1;
      sevAgg[s].impacto += Number(f.impacto_brl ?? 0);
    }
  }

  for (const sev of ["CRITICA", "ALTA", "MEDIA", "BAIXA", "INFO"] as Severidade[]) {
    const stats = sevAgg[sev];
    const a = ws.getCell(r, 1);
    const b = ws.getCell(r, 2);
    const c = ws.getCell(r, 3);
    a.value = SEV_LABEL[sev];
    a.fill = { type: "pattern", pattern: "solid", fgColor: { argb: SEV_FILL[sev] } };
    a.font = { name: FONT_FAMILY, bold: true, size: 10, color: { argb: SEV_TEXT[sev] } };
    a.alignment = { vertical: "middle", horizontal: "center" };
    b.value = stats.qtd;
    b.numFmt = COL_INT;
    b.alignment = { vertical: "middle", horizontal: "right" };
    c.value = stats.impacto;
    c.numFmt = COL_BRL;
    c.alignment = { vertical: "middle", horizontal: "right" };
    [a, b, c].forEach((cell) => (cell.border = thinBorder()));
    ws.getRow(r).height = DATA_ROW_HEIGHT;
    r++;
  }

  // Linha total
  const totalImp = Object.values(sevAgg).reduce((s, v) => s + v.impacto, 0);
  const totalQtd = findings.length;
  const tA = ws.getCell(r, 1);
  const tB = ws.getCell(r, 2);
  const tC = ws.getCell(r, 3);
  tA.value = "TOTAL";
  tA.font = { name: FONT_FAMILY, bold: true, size: 11 };
  tA.alignment = { vertical: "middle", horizontal: "center" };
  tB.value = totalQtd;
  tB.numFmt = COL_INT;
  tB.font = { name: FONT_FAMILY, bold: true, size: 11 };
  tB.alignment = { vertical: "middle", horizontal: "right" };
  tC.value = totalImp;
  tC.numFmt = COL_BRL;
  tC.font = { name: FONT_FAMILY, bold: true, size: 11 };
  tC.alignment = { vertical: "middle", horizontal: "right" };
  [tA, tB, tC].forEach((cell) => {
    cell.border = thinBorder();
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
  });
  ws.getRow(r).height = DATA_ROW_HEIGHT;
  r += 3;

  // Distribuição por status (resultado da auditoria)
  ws.getCell(`A${r}`).value = "Distribuição por status (auditoria)";
  ws.getCell(`A${r}`).font = { name: FONT_FAMILY, bold: true, size: 12 };
  ws.getRow(r).height = 24;
  r++;

  ["Status", "Quantidade", "Impacto (R$)"].forEach((h, i) => {
    const cell = ws.getCell(r, i + 1);
    cell.value = h;
    cell.font = { name: FONT_FAMILY, bold: true, size: 11 };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
    cell.border = thinBorder();
  });
  ws.getRow(r).height = HEADER_ROW_HEIGHT;
  r++;

  const statusAggXlsx: Record<FindingStatus, { qtd: number; impacto: number }> = {
    aberto: { qtd: 0, impacto: 0 },
    em_revisao: { qtd: 0, impacto: 0 },
    aceito: { qtd: 0, impacto: 0 },
    contestado: { qtd: 0, impacto: 0 },
    corrigido: { qtd: 0, impacto: 0 },
    dispensado: { qtd: 0, impacto: 0 },
  };
  for (const f of findings) {
    const s = (f.status ?? "aberto") as FindingStatus;
    if (statusAggXlsx[s]) {
      statusAggXlsx[s].qtd += 1;
      statusAggXlsx[s].impacto += Number(f.impacto_brl ?? 0);
    }
  }

  for (const s of STATUS_ORDER) {
    if (statusAggXlsx[s].qtd === 0) continue;
    const a = ws.getCell(r, 1);
    const b = ws.getCell(r, 2);
    const c = ws.getCell(r, 3);
    a.value = STATUS_LABEL[s];
    a.fill = { type: "pattern", pattern: "solid", fgColor: { argb: STATUS_FILL[s] } };
    a.font = { name: FONT_FAMILY, bold: true, size: 10, color: { argb: STATUS_TEXT[s] } };
    a.alignment = { vertical: "middle", horizontal: "center" };
    b.value = statusAggXlsx[s].qtd;
    b.numFmt = COL_INT;
    b.alignment = { vertical: "middle", horizontal: "right" };
    c.value = statusAggXlsx[s].impacto;
    c.numFmt = COL_BRL;
    c.alignment = { vertical: "middle", horizontal: "right" };
    [a, b, c].forEach((cell) => (cell.border = thinBorder()));
    ws.getRow(r).height = DATA_ROW_HEIGHT;
    r++;
  }
  r += 2;

  // Distribuição por grupo
  ws.getCell(`A${r}`).value = "Distribuição por grupo";
  ws.getCell(`A${r}`).font = { name: FONT_FAMILY, bold: true, size: 12 };
  ws.getRow(r).height = 24;
  r++;

  ["Grupo", "Quantidade", "Impacto (R$)"].forEach((h, i) => {
    const cell = ws.getCell(r, i + 1);
    cell.value = h;
    cell.font = { name: FONT_FAMILY, bold: true, size: 11 };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
    cell.border = thinBorder();
  });
  ws.getRow(r).height = HEADER_ROW_HEIGHT;
  r++;

  const grupos = GRUPOS.filter((g) => !["visao_geral", "relatorio", "analiticas"].includes(g.id));
  for (const g of grupos) {
    const list = findings.filter((f) => grupoDoFinding(f.categoria, f.registro, f.campo) === g.id);
    const imp = list.reduce((s, f) => s + Number(f.impacto_brl ?? 0), 0);

    const a = ws.getCell(r, 1);
    const b = ws.getCell(r, 2);
    const c = ws.getCell(r, 3);
    a.value = g.label;
    a.alignment = { vertical: "middle", horizontal: "left" };
    a.font = { name: FONT_FAMILY, size: 10 };
    b.value = list.length;
    b.numFmt = COL_INT;
    b.alignment = { vertical: "middle", horizontal: "right" };
    c.value = imp;
    c.numFmt = COL_BRL;
    c.alignment = { vertical: "middle", horizontal: "right" };
    [a, b, c].forEach((cell) => (cell.border = thinBorder()));
    ws.getRow(r).height = DATA_ROW_HEIGHT;
    r++;
  }

  // Apuração resumida, se disponível
  if (apuracao) {
    r += 2;
    ws.getCell(`A${r}`).value = "Apuração ICMS — Saldo";
    ws.getCell(`A${r}`).font = { name: FONT_FAMILY, bold: true, size: 12 };
    ws.getRow(r).height = 24;
    r++;

    const apurRows: [string, number | string][] = [
      ["Débito declarado", Number(apuracao.vl_total_debitos_declarado ?? 0)],
      ["Débito calculado", Number(apuracao.vl_total_debitos_calc)],
      ["Crédito declarado", Number(apuracao.vl_total_creditos_declarado ?? 0)],
      ["Crédito calculado", Number(apuracao.vl_total_creditos_calc)],
      ["Saldo declarado", Number(apuracao.vl_saldo_apurado_declarado ?? 0)],
      ["Saldo calculado", Number(apuracao.vl_saldo_apurado_calc)],
      ["Diferença (calc − decl)",
        Number(apuracao.vl_saldo_apurado_calc) -
          Number(apuracao.vl_saldo_apurado_declarado ?? 0)],
    ];

    for (const [label, val] of apurRows) {
      const a = ws.getCell(r, 1);
      const b = ws.getCell(r, 2);
      a.value = label;
      a.font = { name: FONT_FAMILY, size: 10, bold: label.startsWith("Saldo") || label.startsWith("Diferença") };
      a.alignment = { vertical: "middle", horizontal: "left" };
      b.value = val;
      b.numFmt = COL_BRL;
      b.font = { name: FONT_FAMILY, size: 10, bold: label.startsWith("Saldo") || label.startsWith("Diferença") };
      b.alignment = { vertical: "middle", horizontal: "right" };
      [a, b].forEach((c) => (c.border = thinBorder()));
      ws.getRow(r).height = DATA_ROW_HEIGHT;
      r++;
    }
  }

  // Larguras de coluna
  ws.getColumn(1).width = 38;
  ws.getColumn(2).width = 22;
  ws.getColumn(3).width = 22;
  ws.getColumn(4).width = 22;
}

// ============================================================================
// Aba genérica: Findings (master)
// ============================================================================
function buildFindingsSheet(wb: ExcelJS.Workbook, findings: Finding[]): void {
  const ws = wb.addWorksheet("Findings");
  setSheetTabColor(ws, "FFA5B4FC");

  ws.columns = [
    { header: "Severidade", key: "sev", width: 12 },
    { header: "Status", key: "status", width: 14 },
    { header: "Grupo", key: "grupo", width: 16 },
    { header: "Categoria", key: "categoria", width: 22 },
    { header: "Registro", key: "registro", width: 10 },
    { header: "Campo", key: "campo", width: 14 },
    { header: "Número Nota", key: "numero", width: 12 },
    { header: "Chave NF-e", key: "chave", width: 46 },
    { header: "Descrição", key: "descricao", width: 70 },
    { header: "Valor SPED", key: "valor_sped", width: 18 },
    { header: "Valor XML", key: "valor_xml", width: 18 },
    { header: "Diferença", key: "diferenca", width: 16 },
    { header: "Impacto (R$)", key: "impacto", width: 18 },
    { header: "Fundamento Legal", key: "fundamento", width: 60 },
    { header: "Ação Corretiva", key: "acao", width: 60 },
    { header: "Nota da Auditoria", key: "audit_note", width: 80 },
  ];

  // Ordena: severidade (CRITICA → INFO) e impacto desc
  const sorted = [...findings].sort((a, b) => {
    const rs = (SEV_RANK[a.severidade] ?? 9) - (SEV_RANK[b.severidade] ?? 9);
    if (rs !== 0) return rs;
    return Number(b.impacto_brl ?? 0) - Number(a.impacto_brl ?? 0);
  });

  for (const f of sorted) {
    const grupo = grupoDoFinding(f.categoria, f.registro, f.campo);
    const grupoLabel = GRUPOS.find((g) => g.id === grupo)?.short ?? grupo;
    const status: FindingStatus = (f.status ?? "aberto") as FindingStatus;
    const row = ws.addRow({
      sev: SEV_LABEL[f.severidade] ?? f.severidade,
      status: STATUS_LABEL[status],
      grupo: grupoLabel,
      categoria: f.categoria,
      registro: f.registro,
      campo: f.campo,
      numero: f.registro === "C100" ? "" : "",
      chave: f.chave,
      descricao: f.descricao,
      valor_sped: f.valor_sped,
      valor_xml: f.valor_xml,
      diferenca: f.diferenca != null ? Number(f.diferenca) : null,
      impacto: Number(f.impacto_brl ?? 0),
      fundamento: f.fundamento,
      acao: f.acao_corretiva,
      audit_note: (f.metadata?.audit_note as string | undefined) ?? "",
    });

    // Severidade colorida na primeira coluna
    const sevCell = row.getCell(1);
    sevCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: SEV_FILL[f.severidade] ?? SEV_FILL.INFO },
    };
    sevCell.font = {
      name: FONT_FAMILY,
      bold: true,
      size: 10,
      color: { argb: SEV_TEXT[f.severidade] ?? SEV_TEXT.INFO },
    };
    sevCell.alignment = { vertical: "middle", horizontal: "center" };

    // Status colorido na segunda coluna
    const stCell = row.getCell(2);
    stCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: STATUS_FILL[status] },
    };
    stCell.font = {
      name: FONT_FAMILY,
      bold: true,
      size: 10,
      color: { argb: STATUS_TEXT[status] },
    };
    stCell.alignment = { vertical: "middle", horizontal: "center" };

    // Chave em fonte monoespaçada (coluna 8 agora)
    row.getCell(8).font = { name: "Consolas", size: 9 };
    row.getCell(8).alignment = { vertical: "middle", horizontal: "left" };

    // Diferença (col 12) e Impacto (col 13) como BRL
    row.getCell(12).numFmt = COL_BRL;
    row.getCell(13).numFmt = COL_BRL;
    row.getCell(12).alignment = { vertical: "middle", horizontal: "right" };
    row.getCell(13).alignment = { vertical: "middle", horizontal: "right" };
    row.getCell(13).font = { name: FONT_FAMILY, bold: true, size: 10 };

    // Wrap em texto longo (descrição, fundamento, ação, audit_note)
    row.getCell(9).alignment = { vertical: "middle", horizontal: "left", wrapText: false };
    row.getCell(14).alignment = { vertical: "middle", horizontal: "left", wrapText: false };
    row.getCell(15).alignment = { vertical: "middle", horizontal: "left", wrapText: false };
    row.getCell(16).alignment = { vertical: "middle", horizontal: "left", wrapText: true };
  }

  applyStandardSheetStyle(ws);
}

// ============================================================================
// Aba: Apuração ICMS
// ============================================================================
function buildApuracaoSheet(wb: ExcelJS.Workbook, apuracao: ApuracaoE110Calc | null): void {
  if (!apuracao) return;
  const ws = wb.addWorksheet("Apuração ICMS");
  setSheetTabColor(ws, "FFFDA4AF");

  ws.columns = [
    { header: "Componente", key: "comp", width: 32 },
    { header: "Declarado em E110 (R$)", key: "decl", width: 24 },
    { header: "Calculado via C190 (R$)", key: "calc", width: 24 },
    { header: "Diferença (R$)", key: "diff", width: 22 },
    { header: "Observação", key: "obs", width: 50 },
  ];

  const linhas: [string, number, number, string][] = [
    [
      "Débitos ICMS",
      Number(apuracao.vl_total_debitos_declarado ?? 0),
      Number(apuracao.vl_total_debitos_calc),
      "Soma de C190 com CFOP saída (5/6/7)",
    ],
    [
      "Créditos ICMS",
      Number(apuracao.vl_total_creditos_declarado ?? 0),
      Number(apuracao.vl_total_creditos_calc),
      "Soma de C190 com CFOP entrada (1/2/3)",
    ],
    [
      "Saldo apurado",
      Number(apuracao.vl_saldo_apurado_declarado ?? 0),
      Number(apuracao.vl_saldo_apurado_calc),
      "Débito − Crédito (positivo = ICMS a recolher)",
    ],
  ];

  for (const [comp, decl, calc, obs] of linhas) {
    const diff = calc - decl;
    const row = ws.addRow({ comp, decl, calc, diff, obs });
    row.getCell(2).numFmt = COL_BRL;
    row.getCell(3).numFmt = COL_BRL;
    row.getCell(4).numFmt = COL_BRL;
    row.getCell(1).font = { name: FONT_FAMILY, bold: true, size: 10 };
    row.getCell(4).font = {
      name: FONT_FAMILY,
      bold: true,
      size: 10,
      color: { argb: Math.abs(diff) < 0.01 ? "FF334155" : diff > 0 ? "FF991B1B" : "FF166534" },
    };
    row.getCell(2).alignment = { vertical: "middle", horizontal: "right" };
    row.getCell(3).alignment = { vertical: "middle", horizontal: "right" };
    row.getCell(4).alignment = { vertical: "middle", horizontal: "right" };
  }

  if (!apuracao.e110_existe) {
    const r = ws.addRow({
      comp: "ATENÇÃO",
      decl: "",
      calc: "",
      diff: "",
      obs: "E110 ausente no SPED — todos os valores 'declarados' acima são zero.",
    });
    r.getCell(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: SEV_FILL.CRITICA },
    };
    r.getCell(1).font = { name: FONT_FAMILY, bold: true, size: 10, color: { argb: SEV_TEXT.CRITICA } };
    r.getCell(5).font = { name: FONT_FAMILY, bold: true, size: 10, color: { argb: SEV_TEXT.CRITICA } };
  }

  applyStandardSheetStyle(ws);
}

// ============================================================================
// Aba: Cancelamentos irregulares
// ============================================================================
function buildCancelamentosSheet(wb: ExcelJS.Workbook, list: CancXmlVigente[]): void {
  if (list.length === 0) return;
  const ws = wb.addWorksheet("Cancelamentos");
  setSheetTabColor(ws, "FFFBBF24");

  ws.columns = [
    { header: "Número Nota", key: "numero", width: 14 },
    { header: "Chave NF-e", key: "chave", width: 46 },
    { header: "Data Emissão", key: "data", width: 14 },
    { header: "Sit. SPED (cod_sit)", key: "sit_sped", width: 18 },
    { header: "Status XML", key: "status_xml", width: 16 },
    { header: "cStat Protocolo", key: "cstat", width: 16 },
    { header: "Qtd Eventos XML", key: "eventos", width: 16 },
    { header: "Valor Nota (R$)", key: "valor", width: 18 },
  ];

  for (const v of list) {
    const row = ws.addRow({
      numero: v.num_doc,
      chave: v.chave,
      data: v.dt_doc ? new Date(v.dt_doc) : null,
      sit_sped: v.sped_cod_sit,
      status_xml: v.xml_status,
      cstat: v.xml_prot_cstat,
      eventos: v.qtd_eventos_xml,
      valor: Number(v.vl_doc ?? 0),
    });
    row.getCell(2).font = { name: "Consolas", size: 9 };
    row.getCell(3).numFmt = COL_DATE;
    row.getCell(7).numFmt = COL_INT;
    row.getCell(8).numFmt = COL_BRL;
    row.getCell(8).alignment = { vertical: "middle", horizontal: "right" };
    row.getCell(8).font = { name: FONT_FAMILY, bold: true, size: 10 };
  }

  applyStandardSheetStyle(ws);
}

// ============================================================================
// Aba: Créditos SN
// ============================================================================
function buildCreditosSheet(wb: ExcelJS.Workbook, list: CreditoSimplesDivergente[]): void {
  if (list.length === 0) return;
  const ws = wb.addWorksheet("Créditos SN");
  setSheetTabColor(ws, "FF34D399");

  ws.columns = [
    { header: "Número Nota", key: "numero", width: 14 },
    { header: "Chave NF-e", key: "chave", width: 46 },
    { header: "Data Emissão", key: "data", width: 14 },
    { header: "CNPJ Emitente", key: "cnpj", width: 20 },
    { header: "Emitente", key: "emit", width: 40 },
    { header: "CRT", key: "crt", width: 8 },
    { header: "Crédito SPED (R$)", key: "sped", width: 18 },
    { header: "Crédito XML vCredICMSSN (R$)", key: "xml", width: 26 },
    { header: "Diferença (R$)", key: "diff", width: 18 },
    { header: "Sentido", key: "sentido", width: 14 },
  ];

  for (const c of list) {
    const row = ws.addRow({
      numero: c.num_doc,
      chave: c.chave,
      data: c.dt_doc ? new Date(c.dt_doc) : null,
      cnpj: c.emit_cnpj ? formatCnpj(c.emit_cnpj) : "",
      emit: c.emit_xnome,
      crt: c.emit_crt,
      sped: Number(c.sped_vl_icms ?? 0),
      xml: Number(c.xml_vcred_icms_sn ?? 0),
      diff: Number(c.diff ?? 0),
      sentido: c.diff < 0 ? "creditou a menos" : "creditou a mais",
    });
    row.getCell(2).font = { name: "Consolas", size: 9 };
    row.getCell(3).numFmt = COL_DATE;
    row.getCell(7).numFmt = COL_BRL;
    row.getCell(8).numFmt = COL_BRL;
    row.getCell(9).numFmt = COL_BRL;
    row.getCell(9).font = { name: FONT_FAMILY, bold: true, size: 10 };
    row.getCell(10).font = {
      name: FONT_FAMILY,
      size: 10,
      color: { argb: c.diff < 0 ? "FF9A3412" : "FF991B1B" },
    };
  }

  applyStandardSheetStyle(ws);
}

// ============================================================================
// Aba: Omissões XML→SPED
// ============================================================================
function buildXmlSemSpedSheet(wb: ExcelJS.Workbook, list: XmlSemSped[]): void {
  if (list.length === 0) return;
  const ws = wb.addWorksheet("Omissões XML sem SPED");
  setSheetTabColor(ws, "FF86EFAC");

  ws.columns = [
    { header: "Número Nota", key: "numero", width: 14 },
    { header: "Chave NF-e", key: "chave", width: 46 },
    { header: "Modelo", key: "modelo", width: 10 },
    { header: "Série", key: "serie", width: 8 },
    { header: "Emissão", key: "dh_emi", width: 18 },
    { header: "CNPJ Emitente", key: "emit_cnpj", width: 20 },
    { header: "Emitente", key: "emit_nome", width: 36 },
    { header: "UF Emit.", key: "emit_uf", width: 10 },
    { header: "CNPJ Destinatário", key: "dest_cnpj", width: 20 },
    { header: "Destinatário", key: "dest_nome", width: 36 },
    { header: "UF Dest.", key: "dest_uf", width: 10 },
    { header: "Valor NF (R$)", key: "valor", width: 18 },
    { header: "Status", key: "status", width: 14 },
  ];

  for (const x of list) {
    const row = ws.addRow({
      numero: x.numero,
      chave: x.chave,
      modelo: x.modelo,
      serie: x.serie,
      dh_emi: x.dh_emi ? new Date(x.dh_emi) : null,
      emit_cnpj: x.emit_cnpj ? formatCnpj(x.emit_cnpj) : "",
      emit_nome: x.emit_xnome,
      emit_uf: x.emit_uf,
      dest_cnpj: x.dest_cnpj ? formatCnpj(x.dest_cnpj) : "",
      dest_nome: x.dest_xnome,
      dest_uf: x.dest_uf,
      valor: Number(x.vnf ?? 0),
      status: x.status,
    });
    row.getCell(2).font = { name: "Consolas", size: 9 };
    row.getCell(5).numFmt = COL_DATETIME;
    row.getCell(12).numFmt = COL_BRL;
    row.getCell(12).font = { name: FONT_FAMILY, bold: true, size: 10 };
  }

  applyStandardSheetStyle(ws);
}

// ============================================================================
// Aba: Omissões SPED→XML
// ============================================================================
function buildSpedSemXmlSheet(wb: ExcelJS.Workbook, list: SpedSemXml[]): void {
  if (list.length === 0) return;
  const ws = wb.addWorksheet("Omissões SPED sem XML");
  setSheetTabColor(ws, "FF7DD3FC");

  ws.columns = [
    { header: "Número Nota", key: "numero", width: 14 },
    { header: "Chave NF-e", key: "chave", width: 46 },
    { header: "Modelo", key: "modelo", width: 10 },
    { header: "Série", key: "serie", width: 8 },
    { header: "Data Doc.", key: "dt_doc", width: 14 },
    { header: "Cód. Sit.", key: "cod_sit", width: 12 },
    { header: "Valor Doc. (R$)", key: "valor", width: 18 },
  ];

  for (const s of list) {
    const row = ws.addRow({
      numero: s.num_doc,
      chave: s.chave,
      modelo: s.modelo,
      serie: s.ser,
      dt_doc: s.dt_doc ? new Date(s.dt_doc) : null,
      cod_sit: s.cod_sit,
      valor: Number(s.vl_doc ?? 0),
    });
    row.getCell(2).font = { name: "Consolas", size: 9 };
    row.getCell(5).numFmt = COL_DATE;
    row.getCell(7).numFmt = COL_BRL;
    row.getCell(7).font = { name: FONT_FAMILY, bold: true, size: 10 };
  }

  applyStandardSheetStyle(ws);
}

// ============================================================================
// Aba: Eventos NF-e
// ============================================================================
function buildEventosSheet(wb: ExcelJS.Workbook, list: XmlEvento[]): void {
  if (list.length === 0) return;
  const ws = wb.addWorksheet("Eventos NF-e");
  setSheetTabColor(ws, "FFF9A8D4");

  ws.columns = [
    { header: "Chave NF-e", key: "chave", width: 46 },
    { header: "Tipo de Evento", key: "tipo", width: 22 },
    { header: "Código", key: "cod", width: 10 },
    { header: "Nº Seq.", key: "nseq", width: 10 },
    { header: "Data/Hora", key: "data", width: 20 },
    { header: "Protocolo", key: "protocolo", width: 20 },
    { header: "Correção / Justificativa", key: "texto", width: 60 },
  ];

  for (const e of list) {
    const row = ws.addRow({
      chave: e.chave,
      tipo: EVENTO_LABEL[e.tp_evento] ?? e.tp_evento,
      cod: e.cod_evento,
      nseq: e.n_seq_evento,
      data: e.dh_evento ? new Date(e.dh_evento) : null,
      protocolo: e.protocolo,
      texto: e.x_correcao ?? e.x_just ?? "",
    });
    row.getCell(1).font = { name: "Consolas", size: 9 };
    row.getCell(5).numFmt = COL_DATETIME;
  }

  applyStandardSheetStyle(ws);
}

// ============================================================================
// Aba: Top Fornecedores
// ============================================================================
function buildTopFornecedoresSheet(wb: ExcelJS.Workbook, list: TopFornecedor[]): void {
  if (list.length === 0) return;
  const ws = wb.addWorksheet("Top Fornecedores");
  setSheetTabColor(ws, "FFFDE68A");

  ws.columns = [
    { header: "Ranking", key: "rank", width: 10 },
    { header: "Cód. Part.", key: "cod_part", width: 12 },
    { header: "CNPJ", key: "cnpj", width: 20 },
    { header: "Razão Social", key: "nome", width: 44 },
    { header: "UF", key: "uf", width: 8 },
    { header: "Qtd. Documentos", key: "qtd", width: 16 },
    { header: "Total Compras (R$)", key: "total", width: 20 },
    { header: "Total ICMS (R$)", key: "icms", width: 20 },
    { header: "% ICMS médio", key: "pct", width: 14 },
  ];

  list.forEach((f, i) => {
    const row = ws.addRow({
      rank: i + 1,
      cod_part: f.cod_part,
      cnpj: f.cnpj ? formatCnpj(f.cnpj) : "",
      nome: f.nome,
      uf: f.uf,
      qtd: f.qtd_documentos,
      total: Number(f.total_compras ?? 0),
      icms: Number(f.total_icms ?? 0),
      pct: f.pct_icms_medio != null ? Number(f.pct_icms_medio) / 100 : null,
    });
    row.getCell(6).numFmt = COL_INT;
    row.getCell(7).numFmt = COL_BRL;
    row.getCell(8).numFmt = COL_BRL;
    row.getCell(9).numFmt = "0.00%";
    row.getCell(7).font = { name: FONT_FAMILY, bold: true, size: 10 };
  });

  applyStandardSheetStyle(ws);
}

// ============================================================================
// Aba: Ranking CFOPs
// ============================================================================
function buildRankingCfopsSheet(wb: ExcelJS.Workbook, list: RankingCfop[]): void {
  if (list.length === 0) return;
  const ws = wb.addWorksheet("Ranking CFOPs");
  setSheetTabColor(ws, "FFC084FC");

  ws.columns = [
    { header: "CFOP", key: "cfop", width: 10 },
    { header: "Classificação", key: "class", width: 28 },
    { header: "Ocorrências", key: "ocorr", width: 14 },
    { header: "Valor Operações (R$)", key: "vop", width: 22 },
    { header: "Valor ICMS (R$)", key: "icms", width: 20 },
    { header: "Valor BC (R$)", key: "bc", width: 18 },
    { header: "Alíq. Média (%)", key: "aliq", width: 14 },
    { header: "Sem ICMS", key: "semicms", width: 12 },
  ];

  for (const c of list) {
    const row = ws.addRow({
      cfop: c.cfop,
      class: c.classificacao,
      ocorr: c.ocorrencias,
      vop: Number(c.valor_total_operacoes ?? 0),
      icms: Number(c.valor_total_icms ?? 0),
      bc: Number(c.valor_total_bc ?? 0),
      aliq: c.aliquota_media != null ? Number(c.aliquota_media) / 100 : null,
      semicms: c.qtd_sem_icms,
    });
    row.getCell(1).font = { name: "Consolas", bold: true, size: 10 };
    row.getCell(1).alignment = { vertical: "middle", horizontal: "center" };
    row.getCell(3).numFmt = COL_INT;
    row.getCell(4).numFmt = COL_BRL;
    row.getCell(5).numFmt = COL_BRL;
    row.getCell(6).numFmt = COL_BRL;
    row.getCell(7).numFmt = "0.00%";
    row.getCell(8).numFmt = COL_INT;
  }

  applyStandardSheetStyle(ws);
}

// ============================================================================
// API pública
// ============================================================================
export interface BuildXlsxOptions {
  resumo: JobResumo;
  findings: Finding[];
  apuracao: ApuracaoE110Calc | null;
  cancelamentos: CancXmlVigente[];
  xmlSemSped: XmlSemSped[];
  spedSemXml: SpedSemXml[];
  creditos?: CreditoSimplesDivergente[];
  eventos?: XmlEvento[];
  topFornecedores?: TopFornecedor[];
  rankingCfops?: RankingCfop[];
  cobertura?: CoberturaXmls | null;
}

export async function buildAuditXlsx(opts: BuildXlsxOptions): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Audit Fiscal";
  wb.created = new Date();
  wb.title = `Auditoria ${opts.resumo.razao_social ?? ""}`;

  buildResumoSheet(wb, opts.resumo, opts.findings, opts.apuracao, opts.cobertura ?? null);
  buildFindingsSheet(wb, opts.findings);
  buildApuracaoSheet(wb, opts.apuracao);
  buildCancelamentosSheet(wb, opts.cancelamentos);
  buildCreditosSheet(wb, opts.creditos ?? []);
  buildXmlSemSpedSheet(wb, opts.xmlSemSped);
  buildSpedSemXmlSheet(wb, opts.spedSemXml);
  buildEventosSheet(wb, opts.eventos ?? []);
  buildTopFornecedoresSheet(wb, opts.topFornecedores ?? []);
  buildRankingCfopsSheet(wb, opts.rankingCfops ?? []);

  return await wb.xlsx.writeBuffer();
}

export async function downloadAuditXlsx(opts: BuildXlsxOptions): Promise<void> {
  const buffer = await buildAuditXlsx(opts);
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const cnpj = (opts.resumo.cnpj ?? "").replace(/\D/g, "").slice(0, 8) || "audit";
  const periodo = opts.resumo.periodo_ini
    ? opts.resumo.periodo_ini.replace(/-/g, "")
    : format(new Date(), "yyyyMMdd");
  const link = document.createElement("a");
  link.href = url;
  link.download = `auditoria-fiscal-${cnpj}-${periodo}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Marca o grupo como suprimido por TS quando não usado em todas as paths
type _Suppress = GrupoId;
