import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  fetchApuracaoCalculada,
  fetchComposicaoTributaria,
  fetchCoberturaXmls,
  fetchTopFornecedores,
  fetchRankingCfops,
  fetchSpedSemXml,
  fetchXmlEventos,
  fetchEvolucaoDiaria,
  type ApuracaoE110Calc,
  type ComposicaoTributaria,
  type CoberturaXmls,
  type TopFornecedor,
  type RankingCfop,
  type SpedSemXml,
  type XmlEvento,
  type EvolucaoDiaria,
} from "@/lib/queries";
import { fmtBRL, friendlyError } from "@/lib/format";
import { toast } from "sonner";
import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  PieChart as PieIcon,
  Users,
  Activity,
  CalendarDays,
  FileWarning,
  Mail,
} from "lucide-react";

interface Props {
  jobId: string;
}

export function InsightsTab({ jobId }: Props) {
  const [loading, setLoading] = useState(true);
  const [apuracao, setApuracao] = useState<ApuracaoE110Calc | null>(null);
  const [composicao, setComposicao] = useState<ComposicaoTributaria[]>([]);
  const [cobertura, setCobertura] = useState<CoberturaXmls | null>(null);
  const [topForn, setTopForn] = useState<TopFornecedor[]>([]);
  const [cfops, setCfops] = useState<RankingCfop[]>([]);
  const [spedSemXml, setSpedSemXml] = useState<SpedSemXml[]>([]);
  const [eventos, setEventos] = useState<XmlEvento[]>([]);
  const [evolucao, setEvolucao] = useState<EvolucaoDiaria[]>([]);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    (async () => {
      try {
        const [a, c, cv, tf, rc, ss, ev, ed] = await Promise.all([
          fetchApuracaoCalculada(jobId),
          fetchComposicaoTributaria(jobId),
          fetchCoberturaXmls(jobId),
          fetchTopFornecedores(jobId, 10),
          fetchRankingCfops(jobId, 15),
          fetchSpedSemXml(jobId),
          fetchXmlEventos(jobId),
          fetchEvolucaoDiaria(jobId),
        ]);
        if (cancel) return;
        setApuracao(a);
        setComposicao(c);
        setCobertura(cv);
        setTopForn(tf);
        setCfops(rc);
        setSpedSemXml(ss);
        setEventos(ev);
        setEvolucao(ed);
      } catch (e) {
        if (!cancel) toast.error(friendlyError(e));
      } finally {
        if (!cancel) setLoading(false);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [jobId]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full bg-slate-800" />
        <Skeleton className="h-64 w-full bg-slate-800" />
        <Skeleton className="h-64 w-full bg-slate-800" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-100">Insights</h2>
        <p className="text-sm text-slate-400">
          Visão analítica do banco — dados que não viram finding mas merecem atenção do analista.
        </p>
      </div>

      <ApuracaoCard apuracao={apuracao} />
      <ComposicaoCard composicao={composicao} />
      <CoberturaCard cobertura={cobertura} spedSemXmlCount={spedSemXml.length} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <TopFornecedoresCard fornecedores={topForn} />
        <RankingCfopsCard cfops={cfops} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <EventosCard eventos={eventos} />
        <EvolucaoCard evolucao={evolucao} />
      </div>

      {spedSemXml.length > 0 && <SpedSemXmlCard items={spedSemXml} />}
    </div>
  );
}

// =============================================================
// CARDS
// =============================================================

function ApuracaoCard({ apuracao }: { apuracao: ApuracaoE110Calc | null }) {
  if (!apuracao || !apuracao.e110_existe) {
    return (
      <Card className="border-slate-800 bg-slate-900">
        <CardContent className="p-6 text-sm text-slate-400">
          Apuração E110 não disponível no SPED.
        </CardContent>
      </Card>
    );
  }
  const declarado = Number(apuracao.vl_saldo_apurado_declarado ?? 0);
  const calculado = Number(apuracao.vl_saldo_apurado_calc ?? 0);
  const diff = calculado - declarado;
  const pct = declarado !== 0 ? (diff / Math.abs(declarado)) * 100 : null;
  const grave = Math.abs(diff) > 1000;

  return (
    <Card
      className={
        grave
          ? "border-red-700/60 bg-red-950/30"
          : "border-slate-800 bg-slate-900"
      }
    >
      <CardContent className="p-6">
        <div className="mb-4 flex items-center gap-2">
          {grave ? (
            <AlertTriangle className="h-5 w-5 text-red-400" />
          ) : (
            <Activity className="h-5 w-5 text-slate-400" />
          )}
          <h3 className="text-base font-semibold text-slate-100">
            Apuração ICMS — Saldo declarado vs calculado
          </h3>
          {grave && (
            <Badge className="bg-red-600/80 text-white">divergência grave</Badge>
          )}
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Metric label="Débito declarado" value={fmtBRL(apuracao.vl_total_debitos_declarado)} />
          <Metric label="Crédito declarado" value={fmtBRL(apuracao.vl_total_creditos_declarado)} />
          <Metric label="Saldo declarado" value={fmtBRL(declarado)} />
          <Metric
            label="ICMS a recolher"
            value={fmtBRL(apuracao.vl_icms_recolher_declarado)}
          />
        </div>
        <div className="my-4 h-px bg-slate-800" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Metric label="Débito calculado" value={fmtBRL(apuracao.vl_total_debitos_calc)} />
          <Metric label="Crédito calculado" value={fmtBRL(apuracao.vl_total_creditos_calc)} />
          <Metric
            label="Saldo calculado"
            value={fmtBRL(calculado)}
            highlight={grave ? "red" : undefined}
          />
          <Metric
            label="Divergência"
            value={`${diff >= 0 ? "+" : ""}${fmtBRL(diff)}`}
            sub={pct !== null ? `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%` : undefined}
            highlight={grave ? "red" : Math.abs(diff) > 0 ? "amber" : undefined}
          />
        </div>
        {grave && (
          <p className="mt-4 text-xs text-red-200/80">
            A diferença ultrapassa R$ 1.000. Investigue: (a) regime especial / incentivo fiscal não
            informado no SPED; (b) erro de classificação CFOP/CST; (c) crédito tomado indevidamente;
            (d) saldo credor de período anterior não escriturado.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function ComposicaoCard({ composicao }: { composicao: ComposicaoTributaria[] }) {
  if (composicao.length === 0) return null;
  return (
    <Card className="border-slate-800 bg-slate-900">
      <CardContent className="p-6">
        <div className="mb-4 flex items-center gap-2">
          <PieIcon className="h-5 w-5 text-slate-400" />
          <h3 className="text-base font-semibold text-slate-100">Composição tributária</h3>
        </div>
        <div className="space-y-4">
          {composicao.map((c) => (
            <div key={c.direction} className="space-y-2">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="border-slate-700 text-slate-300">
                  {c.direction === "entrada" ? "Entradas" : "Saídas"}
                </Badge>
                <span className="text-xs text-slate-400">
                  {c.qtd_xmls} XMLs · total {fmtBRL(c.total_vnf)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                <TaxPill label="ICMS" valor={c.total_icms} pct={c.pct_icms} cor="#fda4af" />
                <TaxPill label="IPI" valor={c.total_ipi} pct={c.pct_ipi} cor="#fde68a" />
                <TaxPill label="PIS" valor={c.total_pis} pct={c.pct_pis} cor="#86efac" />
                <TaxPill label="COFINS" valor={c.total_cofins} pct={c.pct_cofins} cor="#7dd3fc" />
                <TaxPill
                  label="Carga total"
                  valor={null}
                  pct={c.pct_carga_total}
                  cor="#c084fc"
                  isTotal
                />
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function CoberturaCard({
  cobertura,
  spedSemXmlCount,
}: {
  cobertura: CoberturaXmls | null;
  spedSemXmlCount: number;
}) {
  if (!cobertura) return null;
  const pct = cobertura.pct ?? 0;
  return (
    <Card className="border-slate-800 bg-slate-900">
      <CardContent className="p-6">
        <div className="mb-4 flex items-center gap-2">
          <Activity className="h-5 w-5 text-slate-400" />
          <h3 className="text-base font-semibold text-slate-100">Cobertura XML × SPED</h3>
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Metric label="XMLs ingeridos" value={cobertura.qtd_xmls.toLocaleString("pt-BR")} />
          <Metric label="C100 com chave" value={cobertura.qtd_c100.toLocaleString("pt-BR")} />
          <Metric label="D100 com chave" value={cobertura.qtd_d100.toLocaleString("pt-BR")} />
          <Metric
            label="Cobertura"
            value={`${pct.toFixed(1)}%`}
            highlight={pct >= 90 ? "green" : pct >= 70 ? "amber" : "red"}
          />
        </div>
        {spedSemXmlCount > 0 && (
          <div className="mt-4 flex items-center gap-2 rounded-md border border-amber-700/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
            <FileWarning className="h-4 w-4" />
            <span>
              <strong>{spedSemXmlCount}</strong> nota(s) no SPED sem XML correspondente — possíveis
              omissões de upload ou notas com chave inválida.
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TopFornecedoresCard({ fornecedores }: { fornecedores: TopFornecedor[] }) {
  if (fornecedores.length === 0) {
    return (
      <Card className="border-slate-800 bg-slate-900">
        <CardContent className="p-6 text-sm text-slate-400">Sem fornecedores no período.</CardContent>
      </Card>
    );
  }
  const total = fornecedores.reduce((s, f) => s + Number(f.total_compras ?? 0), 0);
  return (
    <Card className="border-slate-800 bg-slate-900">
      <CardContent className="p-6">
        <div className="mb-4 flex items-center gap-2">
          <Users className="h-5 w-5 text-slate-400" />
          <h3 className="text-base font-semibold text-slate-100">Top fornecedores</h3>
          <span className="text-xs text-slate-400">por valor de compras</span>
        </div>
        <div className="space-y-1">
          {fornecedores.map((f, i) => {
            const v = Number(f.total_compras ?? 0);
            const pctOfTotal = total > 0 ? (v / total) * 100 : 0;
            return (
              <div
                key={`${f.cod_part}-${i}`}
                className="flex items-center justify-between gap-3 rounded px-2 py-2 text-sm hover:bg-slate-800/50"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-5 text-xs text-slate-500">#{i + 1}</span>
                  <div className="min-w-0">
                    <div className="truncate font-medium text-slate-200">{f.nome}</div>
                    <div className="font-mono text-[10px] text-slate-500">
                      {f.cnpj ?? "—"} · {f.uf ?? "—"} · {f.qtd_documentos} doc(s)
                    </div>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-medium text-slate-100">{fmtBRL(v)}</div>
                  <div className="text-[10px] text-slate-500">{pctOfTotal.toFixed(1)}%</div>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function RankingCfopsCard({ cfops }: { cfops: RankingCfop[] }) {
  if (cfops.length === 0) {
    return (
      <Card className="border-slate-800 bg-slate-900">
        <CardContent className="p-6 text-sm text-slate-400">Sem CFOPs no período.</CardContent>
      </Card>
    );
  }
  return (
    <Card className="border-slate-800 bg-slate-900">
      <CardContent className="p-6">
        <div className="mb-4 flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-slate-400" />
          <h3 className="text-base font-semibold text-slate-100">Ranking CFOPs</h3>
          <span className="text-xs text-slate-400">por valor</span>
        </div>
        <div className="space-y-1">
          {cfops.map((c) => {
            const semIcms = c.qtd_sem_icms > 0;
            return (
              <div
                key={c.cfop}
                className="flex items-center justify-between gap-3 rounded px-2 py-2 text-sm hover:bg-slate-800/50"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-200">
                    {c.cfop}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-slate-200">{c.classificacao}</div>
                    <div className="text-[10px] text-slate-500">
                      {c.ocorrencias} ocorr. · alíq. média {Number(c.aliquota_media ?? 0).toFixed(2)}%
                      {semIcms && (
                        <span className="ml-1 text-amber-400">
                          · {c.qtd_sem_icms} sem ICMS
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-medium text-slate-100">
                    {fmtBRL(c.valor_total_operacoes)}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    ICMS {fmtBRL(c.valor_total_icms)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function EventosCard({ eventos }: { eventos: XmlEvento[] }) {
  const porTipo = eventos.reduce<Record<string, number>>((acc, e) => {
    acc[e.tp_evento] = (acc[e.tp_evento] ?? 0) + 1;
    return acc;
  }, {});
  const ordem = Object.entries(porTipo).sort((a, b) => b[1] - a[1]);
  return (
    <Card className="border-slate-800 bg-slate-900">
      <CardContent className="p-6">
        <div className="mb-4 flex items-center gap-2">
          <Mail className="h-5 w-5 text-slate-400" />
          <h3 className="text-base font-semibold text-slate-100">Eventos NF-e</h3>
        </div>
        {eventos.length === 0 ? (
          <p className="text-sm text-slate-400">Nenhum evento no período.</p>
        ) : (
          <div className="space-y-2">
            {ordem.map(([tp, qtd]) => (
              <div key={tp} className="flex items-center justify-between">
                <span className="text-sm capitalize text-slate-300">{tp.replace(/_/g, " ")}</span>
                <Badge variant="outline" className="border-slate-700 text-slate-200">
                  {qtd}
                </Badge>
              </div>
            ))}
            <div className="mt-3 border-t border-slate-800 pt-3 text-xs text-slate-400">
              Total: {eventos.length} evento(s)
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function EvolucaoCard({ evolucao }: { evolucao: EvolucaoDiaria[] }) {
  if (evolucao.length === 0) {
    return (
      <Card className="border-slate-800 bg-slate-900">
        <CardContent className="p-6 text-sm text-slate-400">Sem evolução diária.</CardContent>
      </Card>
    );
  }
  const max = Math.max(...evolucao.map((d) => d.qtd_saidas + d.qtd_entradas));
  return (
    <Card className="border-slate-800 bg-slate-900">
      <CardContent className="p-6">
        <div className="mb-4 flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-slate-400" />
          <h3 className="text-base font-semibold text-slate-100">Sazonalidade — notas por dia</h3>
        </div>
        <div className="space-y-1">
          {evolucao.map((d) => {
            const total = d.qtd_saidas + d.qtd_entradas;
            const w = max > 0 ? (total / max) * 100 : 0;
            return (
              <div key={d.data} className="flex items-center gap-2 text-xs">
                <span className="w-20 font-mono text-slate-500">{d.data}</span>
                <div className="relative h-5 flex-1 overflow-hidden rounded bg-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-blue-500/60 to-blue-400/80"
                    style={{ width: `${w}%` }}
                  />
                </div>
                <span className="w-16 text-right text-slate-300">{total}</span>
                <span className="w-24 text-right text-slate-500">
                  {fmtBRL((d.vlr_saidas ?? 0) + (d.vlr_entradas ?? 0))}
                </span>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function SpedSemXmlCard({ items }: { items: SpedSemXml[] }) {
  return (
    <Card className="border-amber-700/40 bg-amber-950/20">
      <CardContent className="p-6">
        <div className="mb-4 flex items-center gap-2">
          <FileWarning className="h-5 w-5 text-amber-400" />
          <h3 className="text-base font-semibold text-slate-100">
            Notas no SPED sem XML correspondente
          </h3>
          <Badge className="bg-amber-600/80 text-white">{items.length}</Badge>
        </div>
        <div className="max-h-72 space-y-1 overflow-y-auto rounded-md border border-amber-900/40 bg-slate-950 p-2">
          {items.slice(0, 100).map((s) => (
            <div
              key={s.chave}
              className="flex items-center justify-between gap-2 rounded px-2 py-1.5 text-xs hover:bg-slate-900"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="font-mono text-[10px] text-slate-500">
                  {s.dt_doc} · mod {s.modelo}
                </span>
                <span className="text-slate-300">nº {s.num_doc}</span>
                <span className="font-mono text-[10px] text-slate-500">
                  {s.chave.slice(0, 8)}…{s.chave.slice(-4)}
                </span>
              </div>
              <span className="shrink-0 font-medium text-slate-200">{fmtBRL(s.vl_doc)}</span>
            </div>
          ))}
          {items.length > 100 && (
            <p className="px-2 py-1 text-center text-xs text-slate-500">
              … e mais {items.length - 100} nota(s).
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// =============================================================
// HELPERS
// =============================================================

function Metric({
  label,
  value,
  sub,
  highlight,
}: {
  label: string;
  value: string;
  sub?: string;
  highlight?: "red" | "amber" | "green";
}) {
  const colorClass =
    highlight === "red"
      ? "text-red-300"
      : highlight === "amber"
        ? "text-amber-300"
        : highlight === "green"
          ? "text-emerald-300"
          : "text-slate-100";
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-slate-500">{label}</div>
      <div className={`mt-1 text-lg font-semibold ${colorClass}`}>{value}</div>
      {sub && <div className="text-[10px] text-slate-400">{sub}</div>}
    </div>
  );
}

function TaxPill({
  label,
  valor,
  pct,
  cor,
  isTotal,
}: {
  label: string;
  valor: number | string | null;
  pct: number | string | null;
  cor: string;
  isTotal?: boolean;
}) {
  return (
    <div
      className={`rounded-md border px-3 py-2 ${
        isTotal ? "border-slate-600 bg-slate-800" : "border-slate-800 bg-slate-950"
      }`}
    >
      <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-slate-400">
        <span className="inline-block h-2 w-2 rounded-full" style={{ background: cor }} />
        {label}
      </div>
      {valor !== null && (
        <div className="mt-1 text-sm font-semibold text-slate-100">{fmtBRL(Number(valor))}</div>
      )}
      <div className="text-xs text-slate-400">{Number(pct ?? 0).toFixed(2)}% do vNF</div>
    </div>
  );
}
