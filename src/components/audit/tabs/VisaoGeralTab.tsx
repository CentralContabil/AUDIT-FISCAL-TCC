import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip as ReTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fmtBRL, formatCnpj } from "@/lib/format";
import type { Finding, Severidade } from "@/types/audit-report";
import { GRUPOS, grupoDoFinding, type GrupoId } from "@/lib/grupos";
import {
  fetchCoberturaXmls,
  type CoberturaXmls,
  type JobResumo,
} from "@/lib/queries";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { NotaReference } from "../NotaReference";
import { FindingDetailModal } from "../FindingDetailModal";
import { FindingStatusBadge } from "../FindingStatusBadge";

const SEV_ORDER: Severidade[] = ["CRITICA", "ALTA", "MEDIA", "BAIXA", "INFO"];
const SEV_COLOR: Record<Severidade, { bg: string; text: string; border: string }> = {
  CRITICA: { bg: "bg-red-950/60", text: "text-red-200", border: "border-l-red-500" },
  ALTA:    { bg: "bg-orange-950/60", text: "text-orange-200", border: "border-l-orange-500" },
  MEDIA:   { bg: "bg-amber-950/60", text: "text-amber-200", border: "border-l-amber-500" },
  BAIXA:   { bg: "bg-blue-950/60", text: "text-blue-200", border: "border-l-blue-500" },
  INFO:    { bg: "bg-slate-900", text: "text-slate-300", border: "border-l-slate-500" },
};
const SEV_BADGE: Record<Severidade, string> = {
  CRITICA: "bg-red-600 text-white",
  ALTA: "bg-orange-500 text-white",
  MEDIA: "bg-amber-600 text-white",
  BAIXA: "bg-blue-600 text-white",
  INFO: "bg-slate-500 text-white",
};

interface Props {
  resumo: JobResumo;
  findings: Finding[];
  onSelectGrupo: (id: GrupoId) => void;
}

export function VisaoGeralTab({ resumo, findings, onSelectGrupo }: Props) {
  const [selectedFinding, setSelectedFinding] = useState<Finding | null>(null);
  const [cobertura, setCobertura] = useState<CoberturaXmls | null>(null);

  useEffect(() => {
    let cancel = false;
    setCobertura(null);
    (async () => {
      try {
        const c = await fetchCoberturaXmls(resumo.job_id);
        if (!cancel) setCobertura(c);
      } catch {
        // silencioso — não impede a renderização do resto
      }
    })();
    return () => {
      cancel = true;
    };
  }, [resumo.job_id, resumo.updated_at, resumo.qtd_xmls, resumo.qtd_findings]);

  const sevAgg = useMemo(() => {
    const init = Object.fromEntries(
      SEV_ORDER.map((s) => [s, { qtd: 0, impacto: 0 }]),
    ) as Record<Severidade, { qtd: number; impacto: number }>;
    for (const f of findings) {
      const sev = f.severidade ?? "INFO";
      if (init[sev]) {
        init[sev].qtd += 1;
        init[sev].impacto += Number(f.impacto_brl ?? 0);
      }
    }
    return init;
  }, [findings]);

  const grupoAgg = useMemo(() => {
    return GRUPOS.filter((g) => g.id !== "visao_geral" && g.id !== "relatorio").map(
      (g) => {
        const list = findings.filter((f) => grupoDoFinding(f.categoria, f.registro, f.campo) === g.id);
        return {
          id: g.id,
          label: g.short,
          color: g.color,
          qtd: list.length,
          impacto: list.reduce((s, f) => s + Number(f.impacto_brl ?? 0), 0),
        };
      },
    );
  }, [findings]);

  const top10 = useMemo(() => {
    return [...findings]
      .sort((a, b) => Number(b.impacto_brl ?? 0) - Number(a.impacto_brl ?? 0))
      .slice(0, 10);
  }, [findings]);

  const impactoTotal = sevAgg.CRITICA.impacto + sevAgg.ALTA.impacto +
    sevAgg.MEDIA.impacto + sevAgg.BAIXA.impacto + sevAgg.INFO.impacto;

  return (
    <div className="space-y-6">
      {/* Escopo header */}
      <Card className="border-slate-800 bg-gradient-to-br from-slate-900 to-slate-900/70">
        <CardContent className="grid grid-cols-1 gap-4 p-6 md:grid-cols-4">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500">
              Empresa
            </div>
            <div className="mt-1 text-base font-semibold text-slate-100">
              {resumo.razao_social}
            </div>
            <div className="font-mono text-xs text-slate-400">
              {formatCnpj(resumo.cnpj)} · {resumo.uf}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500">
              Período
            </div>
            <div className="mt-1 text-base text-slate-200">
              {resumo.periodo_ini} → {resumo.periodo_fim}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500">
              Documentos
            </div>
            <div className="mt-1 text-base text-slate-200">
              {resumo.xmls_processados} XMLs · {resumo.notas_c100} C100 ·{" "}
              {resumo.itens_c170} C170
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500">
              Impacto fiscal total
            </div>
            <div className="mt-1 text-xl font-bold text-emerald-300">
              {fmtBRL(impactoTotal)}
            </div>
            <div className="text-xs text-slate-400">
              {findings.length} divergências
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Cobertura de XMLs */}
      <CoberturaCard cobertura={cobertura} />


      {/* Cards de severidade */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(["CRITICA", "ALTA", "MEDIA", "BAIXA"] as const).map((sev) => {
          const c = SEV_COLOR[sev];
          const stats = sevAgg[sev];
          return (
            <Card
              key={sev}
              className={`border-slate-800 ${c.bg} border-l-4 ${c.border}`}
            >
              <CardContent className="p-5">
                <div className={`text-[10px] uppercase tracking-wider ${c.text} opacity-80`}>
                  {sev === "CRITICA" ? "Crítica" : sev === "ALTA" ? "Alta" :
                   sev === "MEDIA" ? "Média" : "Baixa"}
                </div>
                <div className="mt-1 text-3xl font-bold text-slate-100">
                  {stats.qtd}
                </div>
                <div className="mt-1 text-xs text-slate-400">
                  {fmtBRL(stats.impacto)}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Gráfico de impacto por grupo */}
      <Card className="border-slate-800 bg-slate-900">
        <CardHeader>
          <CardTitle className="text-base text-slate-100">
            Impacto por grupo de divergência
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={grupoAgg.filter((g) => g.qtd > 0)}
                margin={{ top: 8, right: 24, bottom: 8, left: 12 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="label"
                  stroke="#64748b"
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                />
                <YAxis
                  stroke="#64748b"
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  tickFormatter={(v: number) =>
                    v >= 1000 ? `R$ ${(v / 1000).toFixed(0)}k` : `R$ ${v.toFixed(0)}`
                  }
                />
                <ReTooltip
                  contentStyle={{
                    background: "#0f172a",
                    border: "1px solid #334155",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                  labelStyle={{ color: "#e2e8f0", fontWeight: 600 }}
                  itemStyle={{ color: "#e2e8f0" }}
                  formatter={(v: number) => [fmtBRL(v), "Impacto"]}
                  cursor={{ fill: "transparent" }}
                />
                <Bar
                  dataKey="impacto"
                  radius={[6, 6, 0, 0]}
                  cursor="pointer"
                  onClick={(e: { id?: GrupoId }) => e?.id && onSelectGrupo(e.id)}
                  activeBar={{ stroke: "#ffffff", strokeWidth: 2, fillOpacity: 1 }}
                >
                  {grupoAgg.map((g) => (
                    <Cell key={g.id} fill={g.color} fillOpacity={0.85} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Top 10 findings por impacto */}
      <Card className="border-slate-800 bg-slate-900">
        <CardHeader>
          <CardTitle className="text-base text-slate-100">
            Top 10 divergências por impacto
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {top10.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Nenhuma divergência encontrada ✓
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-slate-800 hover:bg-transparent">
                  <TableHead className="text-slate-400">Sev.</TableHead>
                  <TableHead className="text-slate-400">Status</TableHead>
                  <TableHead className="text-slate-400">Categoria</TableHead>
                  <TableHead className="text-slate-400">Referência</TableHead>
                  <TableHead className="text-slate-400">Descrição</TableHead>
                  <TableHead className="text-right text-slate-400">Impacto</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {top10.map((f) => (
                  <TableRow
                    key={f.id}
                    className="cursor-pointer border-slate-800 hover:bg-slate-800/40"
                    onClick={() => setSelectedFinding(f)}
                  >
                    <TableCell>
                      <Badge className={SEV_BADGE[f.severidade]}>
                        {f.severidade}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <FindingStatusBadge status={f.status} metadata={f.metadata} />
                    </TableCell>
                    <TableCell className="text-xs text-slate-300">
                      {f.categoria}
                      <div className="text-[10px] text-slate-500">{f.registro ?? "—"}</div>
                    </TableCell>
                    <TableCell>
                      {f.chave ? (
                        <NotaReference chave={f.chave} compact />
                      ) : (
                        <span className="text-xs text-slate-500">—</span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-md text-sm text-slate-200">
                      <span className="line-clamp-2">{f.descricao}</span>
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold text-slate-100">
                      {fmtBRL(f.impacto_brl)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <FindingDetailModal
        finding={selectedFinding}
        jobId={resumo.job_id}
        open={!!selectedFinding}
        onOpenChange={(o) => !o && setSelectedFinding(null)}
      />
    </div>
  );
}

function CoberturaCard({ cobertura }: { cobertura: CoberturaXmls | null }) {
  if (!cobertura || cobertura.qtd_docs_sped === 0) return null;

  const pct = cobertura.pct;
  const isGood = pct >= 90;
  const isWarn = pct >= 50 && pct < 90;
  const isBad = pct < 50;

  const bg = isGood
    ? "border-emerald-900/40 bg-emerald-950/30"
    : isWarn
      ? "border-amber-900/40 bg-amber-950/30"
      : "border-red-900/50 bg-red-950/40";
  const text = isGood
    ? "text-emerald-200"
    : isWarn
      ? "text-amber-200"
      : "text-red-200";
  const muted = isGood
    ? "text-emerald-300/80"
    : isWarn
      ? "text-amber-300/80"
      : "text-red-300/80";
  const bar = isGood
    ? "bg-emerald-500"
    : isWarn
      ? "bg-amber-500"
      : "bg-red-500";
  const Icon = isGood ? CheckCircle2 : AlertTriangle;

  return (
    <Card className={bg}>
      <CardContent className="space-y-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${text}`} />
            <div>
              <div className={`text-sm font-semibold ${text}`}>
                Cobertura de XMLs vs Documentos SPED
              </div>
              <div className={`text-xs ${muted}`}>
                {cobertura.qtd_xmls} XMLs ingeridos para{" "}
                {cobertura.qtd_docs_sped} documentos no SPED ({cobertura.qtd_c100} NFe +{" "}
                {cobertura.qtd_d100} CT-e)
              </div>
            </div>
          </div>
          <div className={`text-right text-2xl font-bold tabular-nums ${text}`}>
            {pct.toFixed(0)}%
          </div>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-800/80">
          <div
            className={`h-full ${bar} transition-all`}
            style={{ width: `${Math.min(pct, 100)}%` }}
          />
        </div>
        {isBad && (
          <p className={`text-xs leading-relaxed ${muted}`}>
            Cobertura baixa: a auditoria de entradas (créditos ICMS, validação
            de NCM/CFOP de fornecedores, manifestação do destinatário) fica
            parcialmente cega. Para análise completa, colete também os XMLs
            recebidos (NFe modelo 55 + CT-e modelo 57) e refaça o upload.
          </p>
        )}
        {isWarn && (
          <p className={`text-xs leading-relaxed ${muted}`}>
            Cobertura parcial: análise de saídas está completa, mas algumas
            validações de entrada podem ficar limitadas. Verifique se faltam
            XMLs recebidos no upload.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

