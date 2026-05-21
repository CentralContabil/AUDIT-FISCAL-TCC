import { useEffect, useState } from "react";
import { format } from "date-fns";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as ReTooltip,
  XAxis,
  YAxis,
  Legend,
} from "recharts";
import { LineChart as LineChartIcon, TrendingUp, Trophy, PieChart as PieIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fmtBRL, formatCnpj, friendlyError } from "@/lib/format";
import {
  fetchComposicaoTributaria,
  fetchEvolucaoDiaria,
  fetchRankingCfops,
  fetchTopFornecedores,
  type ComposicaoTributaria,
  type EvolucaoDiaria,
  type RankingCfop,
  type TopFornecedor,
} from "@/lib/queries";

const PALETTE = ["#a5b4fc", "#fda4af", "#fbbf24", "#86efac", "#7dd3fc", "#c084fc", "#fde68a", "#f9a8d4"];

interface Props {
  jobId: string;
}

export function AnaliticasTab({ jobId }: Props) {
  const [topForn, setTopForn] = useState<TopFornecedor[] | null>(null);
  const [cfops, setCfops] = useState<RankingCfop[] | null>(null);
  const [composicao, setComposicao] = useState<ComposicaoTributaria[] | null>(null);
  const [evolucao, setEvolucao] = useState<EvolucaoDiaria[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    setTopForn(null);
    setCfops(null);
    setComposicao(null);
    setEvolucao(null);
    (async () => {
      try {
        const [tf, rc, ct, ev] = await Promise.all([
          fetchTopFornecedores(jobId, 10),
          fetchRankingCfops(jobId, 10),
          fetchComposicaoTributaria(jobId),
          fetchEvolucaoDiaria(jobId),
        ]);
        if (cancel) return;
        setTopForn(tf);
        setCfops(rc);
        setComposicao(ct);
        setEvolucao(ev);
      } catch (e) {
        if (!cancel) setError(friendlyError(e));
      }
    })();
    return () => {
      cancel = true;
    };
  }, [jobId]);

  if (error) {
    return (
      <Card className="border-red-800 bg-red-950/40">
        <CardContent className="p-6 text-sm text-red-300">{error}</CardContent>
      </Card>
    );
  }

  const composicaoSaida = composicao?.find((c) => c.direction === "saida");
  const composicaoEntrada = composicao?.find((c) => c.direction === "entrada");

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <LineChartIcon className="h-5 w-5 text-amber-300" />
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Analíticas</h2>
          <p className="text-xs text-slate-400">
            Top fornecedores, ranking CFOPs, composição tributária e evolução diária.
          </p>
        </div>
      </div>

      {/* Composição tributária - 2 cards (entrada / saida) */}
      <div className="grid gap-3 md:grid-cols-2">
        <ComposicaoCard direction="entrada" data={composicaoEntrada ?? null} loading={composicao === null} />
        <ComposicaoCard direction="saida" data={composicaoSaida ?? null} loading={composicao === null} />
      </div>

      {/* Evolução diária */}
      <Card className="border-slate-800 bg-slate-900">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-slate-100">
            <TrendingUp className="h-4 w-4 text-amber-300" />
            Evolução diária — Débito vs Crédito ICMS
          </CardTitle>
        </CardHeader>
        <CardContent>
          {evolucao === null ? (
            <Skeleton className="h-64 w-full bg-slate-800" />
          ) : evolucao.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Sem movimentação diária para exibir.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={evolucao.map((e) => ({
                    data: format(new Date(e.data), "dd/MM"),
                    debito: Number(e.icms_debito ?? 0),
                    credito: Number(e.icms_credito_potencial ?? 0),
                  }))}
                  margin={{ top: 8, right: 24, bottom: 8, left: 12 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="data" stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                  <YAxis
                    stroke="#64748b"
                    tick={{ fill: "#94a3b8", fontSize: 10 }}
                    tickFormatter={(v: number) =>
                      v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v.toFixed(0)
                    }
                  />
                  <ReTooltip
                    contentStyle={{
                      background: "#0f172a",
                      border: "1px solid #334155",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                    formatter={(v: number) => fmtBRL(v)}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="debito" name="Débito (saída)" stroke="#fda4af" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="credito" name="Crédito (entrada)" stroke="#86efac" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Top fornecedores */}
      <Card className="border-slate-800 bg-slate-900">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-slate-100">
            <Trophy className="h-4 w-4 text-amber-300" />
            Top 10 fornecedores por volume de compras
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {topForn === null ? (
            <div className="space-y-2 p-4">
              <Skeleton className="h-10 w-full bg-slate-800" />
              <Skeleton className="h-10 w-full bg-slate-800" />
            </div>
          ) : topForn.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Nenhum fornecedor de entrada identificado.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-slate-800 hover:bg-transparent">
                  <TableHead className="text-slate-400">#</TableHead>
                  <TableHead className="text-slate-400">Fornecedor</TableHead>
                  <TableHead className="text-slate-400">UF</TableHead>
                  <TableHead className="text-right text-slate-400">Docs</TableHead>
                  <TableHead className="text-right text-slate-400">Compras</TableHead>
                  <TableHead className="text-right text-slate-400">ICMS</TableHead>
                  <TableHead className="text-right text-slate-400">% ICMS</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {topForn.map((f, i) => (
                  <TableRow key={f.cod_part} className="border-slate-800">
                    <TableCell className="text-xs text-slate-500">{i + 1}</TableCell>
                    <TableCell>
                      <div className="text-sm font-medium text-slate-200">{f.nome}</div>
                      <div className="font-mono text-[10px] text-slate-500">
                        {f.cnpj ? formatCnpj(f.cnpj) : "—"}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-slate-400">{f.uf ?? "—"}</TableCell>
                    <TableCell className="text-right text-xs text-slate-300">
                      {f.qtd_documentos}
                    </TableCell>
                    <TableCell className="text-right font-mono text-sm text-slate-100">
                      {fmtBRL(f.total_compras)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-slate-300">
                      {fmtBRL(f.total_icms)}
                    </TableCell>
                    <TableCell className="text-right text-xs text-slate-300">
                      {f.pct_icms_medio != null ? `${f.pct_icms_medio}%` : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Ranking CFOPs */}
      <Card className="border-slate-800 bg-slate-900">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-slate-100">
            <PieIcon className="h-4 w-4 text-amber-300" />
            Top 10 CFOPs por valor de operação
          </CardTitle>
        </CardHeader>
        <CardContent>
          {cfops === null ? (
            <Skeleton className="h-64 w-full bg-slate-800" />
          ) : cfops.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Sem CFOPs movimentados.
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={cfops.map((c) => ({
                      cfop: c.cfop,
                      valor: Number(c.valor_total_operacoes ?? 0),
                    }))}
                    margin={{ top: 8, right: 16, bottom: 8, left: 8 }}
                    layout="vertical"
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis
                      type="number"
                      stroke="#64748b"
                      tick={{ fill: "#94a3b8", fontSize: 10 }}
                      tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`}
                    />
                    <YAxis
                      type="category"
                      dataKey="cfop"
                      stroke="#64748b"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                      width={48}
                    />
                    <ReTooltip
                      contentStyle={{
                        background: "#0f172a",
                        border: "1px solid #334155",
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                      formatter={(v: number) => fmtBRL(v)}
                    />
                    <Bar dataKey="valor" radius={[0, 4, 4, 0]}>
                      {cfops.map((_, i) => (
                        <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-slate-800 hover:bg-transparent">
                      <TableHead className="text-slate-400">CFOP</TableHead>
                      <TableHead className="text-slate-400">Classificação</TableHead>
                      <TableHead className="text-right text-slate-400">Ocorrências</TableHead>
                      <TableHead className="text-right text-slate-400">Valor</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {cfops.map((c) => (
                      <TableRow key={c.cfop} className="border-slate-800">
                        <TableCell className="font-mono text-xs">
                          <Badge variant="outline" className="border-slate-700 text-slate-300">
                            {c.cfop}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-slate-400">{c.classificacao}</TableCell>
                        <TableCell className="text-right text-xs text-slate-300">
                          {c.ocorrencias}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-slate-200">
                          {fmtBRL(c.valor_total_operacoes)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function ComposicaoCard({
  direction,
  data,
  loading,
}: {
  direction: "entrada" | "saida";
  data: ComposicaoTributaria | null;
  loading: boolean;
}) {
  const label = direction === "entrada" ? "Entradas" : "Saídas";

  if (loading) {
    return <Skeleton className="h-56 w-full bg-slate-800" />;
  }

  if (!data) {
    return (
      <Card className="border-slate-800 bg-slate-900">
        <CardContent className="p-6 text-center text-sm text-slate-400">
          Sem dados de {label.toLowerCase()}.
        </CardContent>
      </Card>
    );
  }

  const pieData = [
    { name: "ICMS", value: Number(data.total_icms ?? 0), color: "#fda4af" },
    { name: "IPI", value: Number(data.total_ipi ?? 0), color: "#fbbf24" },
    { name: "PIS", value: Number(data.total_pis ?? 0), color: "#86efac" },
    { name: "COFINS", value: Number(data.total_cofins ?? 0), color: "#7dd3fc" },
    { name: "ICMS-ST", value: Number(data.total_icms_st ?? 0), color: "#c084fc" },
  ].filter((p) => p.value > 0);

  return (
    <Card className="border-slate-800 bg-slate-900">
      <CardHeader>
        <CardTitle className="text-sm text-slate-100">
          Composição tributária — {label} ({data.qtd_xmls} XMLs)
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Total NF</span>
              <span className="font-mono font-semibold text-slate-100">{fmtBRL(data.total_vnf)}</span>
            </div>
            {pieData.map((p) => (
              <div key={p.name} className="flex justify-between">
                <span className="flex items-center gap-1.5 text-slate-400">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
                  {p.name}
                </span>
                <span className="font-mono text-slate-200">{fmtBRL(p.value)}</span>
              </div>
            ))}
            <div className="flex justify-between border-t border-slate-800 pt-1.5">
              <span className="text-slate-400">Carga total</span>
              <span className="font-mono font-semibold text-slate-100">
                {data.pct_carga_total != null ? `${data.pct_carga_total}%` : "—"}
              </span>
            </div>
          </div>
          <div className="h-32">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" innerRadius={28} outerRadius={48} paddingAngle={2}>
                  {pieData.map((p) => (
                    <Cell key={p.name} fill={p.color} />
                  ))}
                </Pie>
                <ReTooltip
                  contentStyle={{
                    background: "#0f172a",
                    border: "1px solid #334155",
                    borderRadius: 8,
                    fontSize: 11,
                  }}
                  formatter={(v: number) => fmtBRL(v)}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
