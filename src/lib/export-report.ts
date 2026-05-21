import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import type { AuditReport } from "@/types/audit-report";

const fmtBRL = (v: number | null | undefined) =>
  (v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const fmtCNPJ = (cnpj: string) =>
  (cnpj ?? "").replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");

export function exportToExcel(report: AuditReport) {
  const wb = XLSX.utils.book_new();

  const resumoRows = [
    ["RELATÓRIO DE AUDITORIA FISCAL"],
    [],
    ["Razão Social", report.escopo.razao_social],
    ["CNPJ", fmtCNPJ(report.escopo.cnpj)],
    ["UF", report.escopo.uf],
    ["Período", `${report.escopo.periodo_ini} a ${report.escopo.periodo_fim}`],
    [],
    ["XMLs processados", report.escopo.xmls_processados],
    ["Registros SPED", report.escopo.qtd_registros],
    ["Notas C100", report.escopo.notas_c100],
    ["Itens C170", report.escopo.itens_c170],
    [],
    ["Findings críticos", report.resumo_executivo.criticas],
    ["Findings altos", report.resumo_executivo.altas],
    ["Findings médios", report.resumo_executivo.medias],
    ["Findings baixos", report.resumo_executivo.baixas],
    ["Total findings", report.resumo_executivo.total_findings],
    ["Impacto total (R$)", report.resumo_executivo.impacto_total],
    [],
    ["Gerado em", new Date(report.gerado_em).toLocaleString("pt-BR")],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(resumoRows), "Resumo");

  const findingsRows: (string | number)[][] = [
    ["Severidade", "Categoria", "Registro", "Campo", "Chave NF-e", "Descrição", "Valor SPED", "Valor XML", "Diferença", "Impacto BRL", "Fundamento", "Ação corretiva", "Status (preencher)"],
    ...report.top_findings.map((f) => [
      f.severidade, f.categoria, f.registro ?? "", f.campo ?? "",
      f.chave ?? "", f.descricao,
      f.valor_sped ?? "", f.valor_xml ?? "",
      f.diferenca ?? "", f.impacto_brl ?? 0,
      f.fundamento ?? "", f.acao_corretiva ?? "",
      "",
    ]),
  ];
  const wsFindings = XLSX.utils.aoa_to_sheet(findingsRows);
  wsFindings["!cols"] = [
    { wch: 10 }, { wch: 12 }, { wch: 8 }, { wch: 14 }, { wch: 46 },
    { wch: 50 }, { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 14 },
    { wch: 40 }, { wch: 50 }, { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsFindings, "Findings");

  const docsRows: (string | number)[][] = [
    [`XMLs sem SPED (${report.documentos_ausentes.xml_sem_sped.length})`],
    ["Chave", "Modelo", "Número", "Emitente", "VNF", "Data emissão"],
    ...report.documentos_ausentes.xml_sem_sped.map((d) => [d.chave, d.modelo, d.numero, d.emit_xnome, d.vnf, d.dh_emi]),
    [],
    [`SPED sem XML (${report.documentos_ausentes.sped_sem_xml.length})`],
    ["Chave", "Modelo", "Núm doc", "Série", "Data", "Valor", "Cod sit"],
    ...report.documentos_ausentes.sped_sem_xml.map((d) => [d.chave, d.modelo, d.num_doc, d.ser, d.dt_doc, d.vl_doc, d.cod_sit]),
    [],
    [`Cancelados escriturados (${report.documentos_ausentes.cancelados_escriturados.length})`],
    ["Chave", "Núm doc", "Data", "Valor", "Cod sit"],
    ...report.documentos_ausentes.cancelados_escriturados.map((d) => [d.chave, d.num_doc, d.dt_doc, d.vl_doc, d.cod_sit]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(docsRows), "Docs ausentes");

  const r = report.recalculos;
  const recRows: (string | number)[][] = [
    ["Métrica", "Calculado", "Declarado", "Diferença"],
    ["E110 Débito ICMS", r.e110.debito_calculado, r.e110.debito_declarado ?? "—", r.e110.diff_debito ?? "—"],
    ["E110 Crédito ICMS", r.e110.credito_calculado, r.e110.credito_declarado ?? "—", r.e110.diff_credito ?? "—"],
    ["E110 Saldo ICMS", r.e110.saldo_calculado ?? "—", r.e110.saldo_declarado ?? "—", "—"],
    ["E210 Retenção ST", r.e210.retencao_calculada, r.e210.retencao_declarada ?? "—", r.e210.diff ?? "—"],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(recRows), "Recálculos");

  const fileName = `auditoria_${report.escopo.cnpj}_${report.escopo.periodo_ini}.xlsx`;
  XLSX.writeFile(wb, fileName);
}

export function exportToPDF(report: AuditReport) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const margin = 14;
  let y = margin;

  doc.setFontSize(16);
  doc.text("Relatório de Auditoria Fiscal", margin, y); y += 6;
  doc.setFontSize(10); doc.setTextColor(100);
  doc.text(`Gerado em ${new Date(report.gerado_em).toLocaleString("pt-BR")}`, margin, y); y += 8;

  doc.setTextColor(0); doc.setFontSize(12);
  doc.text(report.escopo.razao_social, margin, y); y += 5;
  doc.setFontSize(10);
  doc.text(`CNPJ ${fmtCNPJ(report.escopo.cnpj)} · UF ${report.escopo.uf}`, margin, y); y += 5;
  doc.text(`Período: ${report.escopo.periodo_ini} a ${report.escopo.periodo_fim}`, margin, y); y += 8;

  autoTable(doc, {
    startY: y,
    head: [["CRÍTICA", "ALTA", "MÉDIA", "BAIXA", "TOTAL", "IMPACTO R$"]],
    body: [[
      String(report.resumo_executivo.criticas),
      String(report.resumo_executivo.altas),
      String(report.resumo_executivo.medias),
      String(report.resumo_executivo.baixas),
      String(report.resumo_executivo.total_findings),
      fmtBRL(report.resumo_executivo.impacto_total),
    ]],
    theme: "grid",
    headStyles: { fillColor: [40, 40, 40] },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  doc.setFontSize(12);
  doc.text(`Findings (${report.top_findings.length})`, margin, y); y += 4;
  autoTable(doc, {
    startY: y,
    head: [["Sev", "Cat", "Reg", "Campo", "Descrição", "Impacto R$"]],
    body: report.top_findings.map((f) => [
      f.severidade, f.categoria, f.registro ?? "", f.campo ?? "",
      f.descricao, fmtBRL(f.impacto_brl ?? 0),
    ]),
    theme: "striped",
    styles: { fontSize: 8, cellPadding: 1.5 },
    columnStyles: { 4: { cellWidth: 70 } },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;

  if (report.top_findings.length > 0) {
    if (y > 250) { doc.addPage(); y = margin; }
    doc.setFontSize(12); doc.setTextColor(0);
    doc.text("Ações corretivas detalhadas", margin, y); y += 5;

    report.top_findings.forEach((f, i) => {
      if (y > 270) { doc.addPage(); y = margin; }
      doc.setFontSize(9); doc.setTextColor(60);
      const desc = doc.splitTextToSize(`${i + 1}. [${f.severidade}] ${f.descricao}`, 180);
      doc.text(desc, margin, y); y += desc.length * 4 + 1;
      if (f.acao_corretiva) {
        doc.setTextColor(20, 80, 20);
        const lines = doc.splitTextToSize(`→ ${f.acao_corretiva}`, 180);
        doc.text(lines, margin + 3, y); y += lines.length * 4 + 1;
      }
      if (f.fundamento) {
        doc.setTextColor(120);
        const lines = doc.splitTextToSize(f.fundamento, 180);
        doc.text(lines, margin + 3, y); y += lines.length * 4 + 3;
      }
    });
  }

  doc.addPage();
  doc.setFontSize(12); doc.setTextColor(0);
  doc.text("Recálculos E110 / E210", margin, margin);
  const r = report.recalculos;
  autoTable(doc, {
    startY: margin + 4,
    head: [["Métrica", "Calculado", "Declarado", "Diferença"]],
    body: [
      ["E110 Débito ICMS", fmtBRL(r.e110.debito_calculado), r.e110.debito_declarado != null ? fmtBRL(r.e110.debito_declarado) : "—", r.e110.diff_debito != null ? fmtBRL(r.e110.diff_debito) : "—"],
      ["E110 Crédito ICMS", fmtBRL(r.e110.credito_calculado), r.e110.credito_declarado != null ? fmtBRL(r.e110.credito_declarado) : "—", r.e110.diff_credito != null ? fmtBRL(r.e110.diff_credito) : "—"],
      ["E110 Saldo ICMS", r.e110.saldo_calculado != null ? fmtBRL(r.e110.saldo_calculado) : "—", r.e110.saldo_declarado != null ? fmtBRL(r.e110.saldo_declarado) : "—", "—"],
      ["E210 Retenção ST", fmtBRL(r.e210.retencao_calculada), r.e210.retencao_declarada != null ? fmtBRL(r.e210.retencao_declarada) : "—", r.e210.diff != null ? fmtBRL(r.e210.diff) : "—"],
    ],
    theme: "grid",
  });

  const fileName = `auditoria_${report.escopo.cnpj}_${report.escopo.periodo_ini}.pdf`;
  doc.save(fileName);
}
