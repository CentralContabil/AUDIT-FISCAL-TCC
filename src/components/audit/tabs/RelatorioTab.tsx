import { useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet, Loader2, CheckCircle2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import {
  fetchApuracaoCalculada,
  fetchCancelamentosVigentes,
  fetchCoberturaXmls,
  fetchCreditoSimplesDivergente,
  fetchRankingCfops,
  fetchSpedSemXml,
  fetchTopFornecedores,
  fetchXmlEventos,
  fetchXmlSemSped,
  type ApuracaoE110Calc,
  type CancXmlVigente,
  type CoberturaXmls,
  type CreditoSimplesDivergente,
  type JobResumo,
  type RankingCfop,
  type SpedSemXml,
  type TopFornecedor,
  type XmlEvento,
  type XmlSemSped,
} from "@/lib/queries";
import { fmtBRL, formatCnpj, friendlyError } from "@/lib/format";
import { downloadAuditXlsx } from "@/lib/xlsx-builder";
import type { Finding, FindingStatus, Severidade } from "@/types/audit-report";
import { GRUPOS, grupoDoFinding } from "@/lib/grupos";
import { FINDING_STATUS_ORDER, FINDING_STATUS_STYLE } from "../FindingStatusBadge";

const SEV_COLOR: Record<Severidade, string> = {
  CRITICA: "bg-red-500",
  ALTA: "bg-orange-500",
  MEDIA: "bg-amber-500",
  BAIXA: "bg-blue-500",
  INFO: "bg-slate-500",
};

interface Props {
  jobId: string;
  resumo: JobResumo;
  findings: Finding[];
}

export function RelatorioTab({ jobId, resumo, findings }: Props) {
  const [apuracao, setApuracao] = useState<ApuracaoE110Calc | null>(null);
  const [cancelamentos, setCancelamentos] = useState<CancXmlVigente[]>([]);
  const [xmlSemSped, setXmlSemSped] = useState<XmlSemSped[]>([]);
  const [spedSemXml, setSpedSemXml] = useState<SpedSemXml[]>([]);
  const [creditos, setCreditos] = useState<CreditoSimplesDivergente[]>([]);
  const [eventos, setEventos] = useState<XmlEvento[]>([]);
  const [topForn, setTopForn] = useState<TopFornecedor[]>([]);
  const [cfops, setCfops] = useState<RankingCfop[]>([]);
  const [cobertura, setCobertura] = useState<CoberturaXmls | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    (async () => {
      try {
        const [a, c, xs, ss, cr, ev, tf, rc, cv] = await Promise.all([
          fetchApuracaoCalculada(jobId),
          fetchCancelamentosVigentes(jobId),
          fetchXmlSemSped(jobId),
          fetchSpedSemXml(jobId),
          fetchCreditoSimplesDivergente(jobId),
          fetchXmlEventos(jobId),
          fetchTopFornecedores(jobId, 20),
          fetchRankingCfops(jobId, 30),
          fetchCoberturaXmls(jobId),
        ]);
        if (cancel) return;
        setApuracao(a);
        setCancelamentos(c);
        setXmlSemSped(xs);
        setSpedSemXml(ss);
        setCreditos(cr);
        setEventos(ev);
        setTopForn(tf);
        setCfops(rc);
        setCobertura(cv);
      } catch (e) {
        if (!cancel) toast.error(friendlyError(e));
      } finally {
        if (!cancel) setLoading(false);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [jobId, resumo.updated_at, resumo.qtd_xmls, resumo.qtd_findings]);

  const sevAgg = useMemo(() => {
    const init: Record<Severidade, number> = { CRITICA: 0, ALTA: 0, MEDIA: 0, BAIXA: 0, INFO: 0 };
    for (const f of findings) {
      const s = (f.severidade ?? "INFO") as Severidade;
      if (init[s] != null) init[s] += 1;
    }
    return init;
  }, [findings]);

  const grupoAgg = useMemo(() => {
    return GRUPOS.filter((g) => g.id !== "visao_geral" && g.id !== "relatorio").map((g) => {
      const list = findings.filter((f) => grupoDoFinding(f.categoria, f.registro, f.campo) === g.id);
      return {
        ...g,
        qtd: list.length,
        impacto: list.reduce((s, f) => s + Number(f.impacto_brl ?? 0), 0),
      };
    });
  }, [findings]);

  const statusAgg = useMemo(() => {
    const init: Record<FindingStatus, { qtd: number; impacto: number }> = {
      aberto: { qtd: 0, impacto: 0 },
      em_revisao: { qtd: 0, impacto: 0 },
      aceito: { qtd: 0, impacto: 0 },
      contestado: { qtd: 0, impacto: 0 },
      corrigido: { qtd: 0, impacto: 0 },
      dispensado: { qtd: 0, impacto: 0 },
    };
    for (const f of findings) {
      const s = (f.status ?? "aberto") as FindingStatus;
      if (init[s]) {
        init[s].qtd += 1;
        init[s].impacto += Number(f.impacto_brl ?? 0);
      }
    }
    return init;
  }, [findings]);

  const impactoTotal = findings.reduce((s, f) => s + Number(f.impacto_brl ?? 0), 0);

  const handleDownload = async () => {
    setGenerating(true);
    try {
      await downloadAuditXlsx({
        resumo,
        findings,
        apuracao,
        cancelamentos,
        xmlSemSped,
        spedSemXml,
        creditos,
        eventos,
        topFornecedores: topForn,
        rankingCfops: cfops,
        cobertura,
      });
      toast.success("Planilha XLSX gerada");
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setGenerating(false);
    }
  };

  // Abas que estarão presentes no arquivo (somente as que têm dados)
  const abas = useMemo(() => {
    const list: { nome: string; qtd: number }[] = [
      { nome: "Resumo", qtd: 1 },
      { nome: "Findings", qtd: findings.length },
    ];
    if (apuracao) list.push({ nome: "Apuração ICMS", qtd: 3 });
    if (cancelamentos.length > 0) list.push({ nome: "Cancelamentos", qtd: cancelamentos.length });
    if (creditos.length > 0) list.push({ nome: "Créditos SN", qtd: creditos.length });
    if (xmlSemSped.length > 0) list.push({ nome: "Omissões XML sem SPED", qtd: xmlSemSped.length });
    if (spedSemXml.length > 0) list.push({ nome: "Omissões SPED sem XML", qtd: spedSemXml.length });
    if (eventos.length > 0) list.push({ nome: "Eventos NF-e", qtd: eventos.length });
    if (topForn.length > 0) list.push({ nome: "Top Fornecedores", qtd: topForn.length });
    if (cfops.length > 0) list.push({ nome: "Ranking CFOPs", qtd: cfops.length });
    return list;
  }, [findings, apuracao, cancelamentos, creditos, xmlSemSped, spedSemXml, eventos, topForn, cfops]);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <FileSpreadsheet className="h-5 w-5 text-emerald-300" />
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Relatório consolidado</h2>
          <p className="text-xs text-slate-400">
            Exporte uma planilha XLSX multi-aba — uma aba por tipo de apontamento, com filtros, formatação e congelamento de cabeçalho.
          </p>
        </div>
      </div>

      {/* Preview cards */}
      <div className="grid gap-3 md:grid-cols-3">
        <Card className="border-slate-800 bg-slate-900">
          <CardContent className="space-y-1 p-5">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Empresa</div>
            <div className="text-base font-semibold text-slate-100">{resumo.razao_social}</div>
            <div className="font-mono text-xs text-slate-400">
              {formatCnpj(resumo.cnpj)} · {resumo.uf}
            </div>
            <div className="pt-2 text-xs text-slate-400">
              Período: {resumo.periodo_ini} → {resumo.periodo_fim}
            </div>
          </CardContent>
        </Card>
        <Card className="border-slate-800 bg-slate-900">
          <CardContent className="space-y-1 p-5">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Volumetria</div>
            <div className="text-base text-slate-200">
              {resumo.xmls_processados} XMLs processados
            </div>
            <div className="text-sm text-slate-400">
              {resumo.notas_c100} notas C100 · {resumo.itens_c170} itens C170
            </div>
            <div className="text-sm text-slate-400">{resumo.sped_registros} registros SPED</div>
          </CardContent>
        </Card>
        <Card className="border-emerald-900/40 bg-emerald-950/30">
          <CardContent className="space-y-1 p-5">
            <div className="text-[10px] uppercase tracking-wider text-emerald-300">
              Impacto fiscal estimado
            </div>
            <div className="text-2xl font-bold text-emerald-200">{fmtBRL(impactoTotal)}</div>
            <div className="text-xs text-emerald-300/80">
              {findings.length} divergências mapeadas
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Distribuição por severidade */}
      <Card className="border-slate-800 bg-slate-900">
        <CardHeader>
          <CardTitle className="text-base text-slate-100">Distribuição por severidade</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 pt-2">
          {(["CRITICA", "ALTA", "MEDIA", "BAIXA", "INFO"] as const).map((sev) => {
            const qtd = sevAgg[sev];
            const pct = findings.length > 0 ? (qtd / findings.length) * 100 : 0;
            return (
              <div key={sev} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">{sev}</span>
                  <span className="text-slate-400">
                    {qtd} ({pct.toFixed(0)}%)
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full ${SEV_COLOR[sev]} transition-all`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Distribuição por status (resultado da auditoria) */}
      <Card className="border-slate-800 bg-slate-900">
        <CardHeader>
          <CardTitle className="text-base text-slate-100">
            Distribuição por status (resultado da auditoria)
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 pt-2 sm:grid-cols-2 lg:grid-cols-3">
          {FINDING_STATUS_ORDER.map((s) => {
            const stats = statusAgg[s];
            if (stats.qtd === 0) return null;
            const style = FINDING_STATUS_STYLE[s];
            const Icon = style.icon;
            return (
              <div
                key={s}
                className={`flex items-center gap-3 rounded-md border ${style.ring} ${style.bg} p-3`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${style.text}`} />
                <div className="flex-1 min-w-0">
                  <div className={`text-sm font-medium ${style.text}`}>{style.label}</div>
                  <div className="font-mono text-[10px] text-slate-400">
                    {fmtBRL(stats.impacto)}
                  </div>
                </div>
                <div className={`font-mono text-lg font-bold ${style.text}`}>
                  {stats.qtd}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Distribuição por grupo */}
      <Card className="border-slate-800 bg-slate-900">
        <CardHeader>
          <CardTitle className="text-base text-slate-100">Divergências por grupo</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {grupoAgg.map((g) => {
            const Icon = g.icon;
            return (
              <div
                key={g.id}
                className="flex items-center gap-3 rounded-md border border-slate-800 bg-slate-950/40 p-3"
              >
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-md"
                  style={{ backgroundColor: `${g.color}25` }}
                >
                  <Icon className="h-4 w-4" style={{ color: g.color }} />
                </div>
                <div className="flex-1">
                  <div className="text-sm font-medium text-slate-200">{g.label}</div>
                  <div className="text-xs text-slate-500">{g.description}</div>
                </div>
                <Badge variant="outline" className="border-slate-700 text-slate-300">
                  {g.qtd}
                </Badge>
                <div className="w-28 text-right font-mono text-xs text-slate-300">
                  {fmtBRL(g.impacto)}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Conteúdo do XLSX — preview de abas */}
      <Card className="border-slate-800 bg-slate-900">
        <CardHeader>
          <CardTitle className="text-base text-slate-100">
            Abas que estarão no arquivo ({abas.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-2">
          {abas.map((aba, i) => (
            <div
              key={aba.nome}
              className="flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-slate-950/40 px-3 py-2 text-sm"
            >
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-slate-500">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="text-slate-200">{aba.nome}</span>
              </div>
              <Badge variant="outline" className="border-slate-700 text-slate-300">
                {aba.qtd}
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Detalhes da formatação */}
      <Card className="border-slate-800 bg-slate-900">
        <CardHeader>
          <CardTitle className="text-base text-slate-100">Formatação aplicada</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 pt-2">
          {[
            "Cabeçalho com altura 30, texto centralizado em negrito",
            "Linhas de dados com altura 20, sem linhas-guia",
            "Bordas finas #CECECE em todas as células",
            "Autofiltro e congelamento do cabeçalho em todas as abas",
            "Severidade colorida (pastel) com badge na coluna 1 de Findings",
            "Valores em R$ formatados como moeda · datas como dd/mm/yyyy",
            "Chave NF-e em fonte monoespaçada (Consolas) para leitura fácil",
            "Cor da aba indica o grupo de apontamento",
          ].map((item, i) => (
            <div key={i} className="flex items-start gap-2 text-sm text-slate-300">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>{item}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Botão de download */}
      <Card className="border-emerald-700/40 bg-gradient-to-br from-emerald-950/30 to-slate-900">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <h3 className="text-base font-semibold text-slate-100">Exportar planilha</h3>
            <p className="text-xs text-slate-400">
              XLSX multi-aba pronto para análise — abre direto no Excel/LibreOffice.
            </p>
          </div>
          <Button
            onClick={handleDownload}
            disabled={generating || loading}
            size="lg"
            className="bg-emerald-600 hover:bg-emerald-500"
          >
            {generating ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Gerando XLSX...
              </>
            ) : loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Carregando dados...
              </>
            ) : (
              <>
                <Download className="mr-2 h-4 w-4" />
                Gerar XLSX
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {loading && (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full bg-slate-800" />
          <Skeleton className="h-10 w-full bg-slate-800" />
        </div>
      )}
    </div>
  );
}
