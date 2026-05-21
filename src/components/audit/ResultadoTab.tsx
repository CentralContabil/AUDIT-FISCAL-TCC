import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { friendlyError } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import type { AuditReport, Finding, Severidade } from "@/types/audit-report";
import { EscopoHeader } from "./EscopoHeader";
import { ExportButtons } from "./ExportButtons";
import { SeverityCards } from "./SeverityCards";
import { FindingsSection } from "./FindingsSection";
import { DocsAusentesSection } from "./DocsAusentesSection";
import { RecalculosSection } from "./RecalculosSection";

export function ResultadoTab({ jobId }: { jobId: string }) {
  const [report, setReport] = useState<AuditReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sevFilter, setSevFilter] = useState<Severidade | null>(null);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    setError(null);
    (async () => {
      const sb = supabase.schema("audit_fiscal" as never);
      const [resumoRes, findingsRes] = await Promise.all([
        sb.from("v_job_resumo").select("*").eq("job_id", jobId).maybeSingle(),
        sb.from("findings").select("*").eq("job_id", jobId)
          .order("severidade", { ascending: true })
          .order("impacto_brl", { ascending: false, nullsFirst: false })
          .limit(500),
      ]);
      if (cancel) return;
      if (resumoRes.error) { setError(friendlyError(resumoRes.error)); setLoading(false); return; }
      if (findingsRes.error) { setError(friendlyError(findingsRes.error)); setLoading(false); return; }

      const resumo = (resumoRes.data ?? {}) as Record<string, unknown>;
      const findings = (findingsRes.data ?? []) as unknown as Finding[];

      const sevInit = (): Record<Severidade, { qtd: number; impacto: number }> => ({
        CRITICA: { qtd: 0, impacto: 0 },
        ALTA: { qtd: 0, impacto: 0 },
        MEDIA: { qtd: 0, impacto: 0 },
        BAIXA: { qtd: 0, impacto: 0 },
        INFO: { qtd: 0, impacto: 0 },
      });
      const findings_por_severidade = sevInit();
      const findings_por_categoria: Record<string, { qtd: number; impacto: number }> = {};
      let impacto_total = 0;
      for (const f of findings) {
        const imp = Number(f.impacto_brl ?? 0);
        impacto_total += imp;
        const sev = (f.severidade ?? "INFO") as Severidade;
        if (findings_por_severidade[sev]) {
          findings_por_severidade[sev].qtd += 1;
          findings_por_severidade[sev].impacto += imp;
        }
        const cat = f.categoria ?? "Outros";
        findings_por_categoria[cat] ??= { qtd: 0, impacto: 0 };
        findings_por_categoria[cat].qtd += 1;
        findings_por_categoria[cat].impacto += imp;
      }

      const num = (v: unknown) => Number(v ?? 0);
      const str = (v: unknown) => (v == null ? "" : String(v));

      const built: AuditReport = {
        job_id: jobId,
        gerado_em: new Date().toISOString(),
        escopo: {
          cnpj: str(resumo.cnpj),
          razao_social: str(resumo.razao_social),
          uf: str(resumo.uf),
          periodo_ini: str(resumo.periodo_ini),
          periodo_fim: str(resumo.periodo_fim),
          qtd_xmls: num(resumo.qtd_xmls),
          xmls_processados: num(resumo.xmls_processados),
          qtd_registros: num(resumo.qtd_registros ?? resumo.sped_registros),
          notas_c100: num(resumo.notas_c100),
          itens_c170: num(resumo.itens_c170),
          qtd_findings: num(resumo.qtd_findings ?? findings.length),
          impacto_total: num(resumo.impacto_total ?? impacto_total),
          status: str(resumo.status) || "pending",
        },
        resumo_executivo: {
          criticas: findings_por_severidade.CRITICA.qtd,
          altas: findings_por_severidade.ALTA.qtd,
          medias: findings_por_severidade.MEDIA.qtd,
          baixas: findings_por_severidade.BAIXA.qtd,
          total_findings: findings.length,
          impacto_total,
        },
        findings_por_severidade,
        findings_por_categoria,
        top_findings: findings,
        documentos_ausentes: { xml_sem_sped: [], sped_sem_xml: [], cancelados_escriturados: [] },
        recalculos: {
          e110: { saldo_calculado: null, debito_calculado: 0, credito_calculado: 0, saldo_declarado: null, debito_declarado: null, credito_declarado: null, diff_debito: null, diff_credito: null },
          e210: { retencao_calculada: 0, retencao_declarada: null, diff: null },
        },
      };
      setReport(built);
      setLoading(false);
    })();
    return () => { cancel = true; };
  }, [jobId]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full bg-slate-800" />
        <Skeleton className="h-24 w-full bg-slate-800" />
        <Skeleton className="h-64 w-full bg-slate-800" />
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-red-800 bg-red-950/40">
        <CardContent className="p-6 text-sm text-red-300">{error}</CardContent>
      </Card>
    );
  }

  if (!report) return null;

  if (report.escopo.status !== "analyzed") {
    return (
      <Card className="border-yellow-700 bg-yellow-950/40">
        <CardContent className="p-6 text-sm text-yellow-200">
          Auditoria ainda não foi executada para este job. Clique em Reauditar acima.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <EscopoHeader escopo={report.escopo} actions={<ExportButtons report={report} />} />
      <SeverityCards
        data={report.findings_por_severidade}
        selected={sevFilter}
        onSelect={setSevFilter}
      />
      <FindingsSection
        report={report}
        severidadeFilter={sevFilter}
        onSeveridadeChange={setSevFilter}
      />
      <section className="space-y-2">
        <h3 className="text-lg font-semibold text-slate-100">Documentos ausentes</h3>
        <DocsAusentesSection docs={report.documentos_ausentes} />
      </section>
      <section className="space-y-2">
        <h3 className="text-lg font-semibold text-slate-100">Recálculos E110 / E210</h3>
        <RecalculosSection recalculos={report.recalculos} />
      </section>
    </div>
  );
}
