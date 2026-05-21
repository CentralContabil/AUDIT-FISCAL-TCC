import { useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Minus, Calculator } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fmtBRL, friendlyError } from "@/lib/format";
import {
  fetchApuracaoCalculada,
  type ApuracaoE110Calc,
} from "@/lib/queries";
import type { Finding, Severidade } from "@/types/audit-report";
import { FindingDetailModal } from "../FindingDetailModal";
import { FindingStatusBadge } from "../FindingStatusBadge";
import { cn } from "@/lib/utils";

const APURACAO_CATEGORIAS = ["valor", "apuracao_divergente", "apuracao_ausente"];

const SEV_BADGE: Record<Severidade, string> = {
  CRITICA: "bg-red-600 text-white",
  ALTA: "bg-orange-500 text-white",
  MEDIA: "bg-amber-600 text-white",
  BAIXA: "bg-blue-600 text-white",
  INFO: "bg-slate-500 text-white",
};

interface Props {
  jobId: string;
  findings: Finding[];
}

interface CompareCardProps {
  title: string;
  declarado: number | null | undefined;
  calculado: number | null | undefined;
  hint?: string;
}

function CompareCard({ title, declarado, calculado, hint }: CompareCardProps) {
  const dec = Number(declarado ?? 0);
  const calc = Number(calculado ?? 0);
  const diff = calc - dec;
  const hasDiff = Math.abs(diff) > 0.01;
  const dir = !hasDiff ? "eq" : diff > 0 ? "up" : "down";

  const dirColor =
    dir === "eq"
      ? "text-slate-400"
      : dir === "up"
        ? "text-red-300"
        : "text-emerald-300";
  const DirIcon = dir === "eq" ? Minus : dir === "up" ? ArrowUpRight : ArrowDownRight;
  const ringColor =
    dir === "eq"
      ? "border-slate-800"
      : dir === "up"
        ? "border-red-900/60"
        : "border-emerald-900/60";

  return (
    <Card className={cn("border bg-slate-900", ringColor)}>
      <CardContent className="space-y-3 p-5">
        <div className="flex items-center justify-between">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
            {title}
          </div>
          <DirIcon className={cn("h-4 w-4", dirColor)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="text-[10px] uppercase text-slate-500">Declarado</div>
            <div className="font-mono text-base text-slate-200">{fmtBRL(dec)}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-500">Calculado</div>
            <div className="font-mono text-base font-semibold text-slate-100">
              {fmtBRL(calc)}
            </div>
          </div>
        </div>
        {hasDiff && (
          <div className={cn("rounded border border-slate-800 bg-slate-950/60 p-2 text-xs", dirColor)}>
            Diferença: <span className="font-mono font-bold">{fmtBRL(diff)}</span>
            {dir === "up" && " (calculado > declarado)"}
            {dir === "down" && " (calculado < declarado)"}
          </div>
        )}
        {hint && <p className="text-[11px] leading-relaxed text-slate-500">{hint}</p>}
      </CardContent>
    </Card>
  );
}

export function ApuracaoIcmsTab({ jobId, findings }: Props) {
  const [apuracao, setApuracao] = useState<ApuracaoE110Calc | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Finding | null>(null);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    (async () => {
      try {
        const data = await fetchApuracaoCalculada(jobId);
        if (!cancel) setApuracao(data);
      } catch (e) {
        if (!cancel) setError(friendlyError(e));
      } finally {
        if (!cancel) setLoading(false);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [jobId]);

  const localFindings = useMemo(
    () => findings.filter((f) => APURACAO_CATEGORIAS.includes(f.categoria)),
    [findings],
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Calculator className="h-5 w-5 text-rose-300" />
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Apuração ICMS</h2>
          <p className="text-xs text-slate-400">
            Saldo declarado em E110 vs recálculo a partir do C190 (CFOPs 1/2/3 = crédito; 5/6/7 = débito).
          </p>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-3 md:grid-cols-3">
          <Skeleton className="h-40 w-full bg-slate-800" />
          <Skeleton className="h-40 w-full bg-slate-800" />
          <Skeleton className="h-40 w-full bg-slate-800" />
        </div>
      ) : error ? (
        <Card className="border-red-800 bg-red-950/40">
          <CardContent className="p-6 text-sm text-red-300">{error}</CardContent>
        </Card>
      ) : !apuracao ? (
        <Card className="border-yellow-700 bg-yellow-950/40">
          <CardContent className="p-6 text-sm text-yellow-200">
            View v_apuracao_e110_calculada não retornou dados para este job. Verifique se C190/E110 foram parseados.
          </CardContent>
        </Card>
      ) : (
        <>
          {!apuracao.e110_existe && (
            <Card className="border-red-800 bg-red-950/40">
              <CardContent className="p-4 text-sm text-red-200">
                ⚠ <strong>E110 ausente:</strong> o SPED não contém registro de apuração.
                Os valores "declarados" exibidos abaixo estão zerados.
              </CardContent>
            </Card>
          )}
          <div className="grid gap-3 md:grid-cols-3">
            <CompareCard
              title="Débitos ICMS"
              declarado={apuracao.vl_total_debitos_declarado}
              calculado={apuracao.vl_total_debitos_calc}
              hint="Saída tributada apurada via C190 (CFOP 5/6/7)"
            />
            <CompareCard
              title="Créditos ICMS"
              declarado={apuracao.vl_total_creditos_declarado}
              calculado={apuracao.vl_total_creditos_calc}
              hint="Entradas creditadas apuradas via C190 (CFOP 1/2/3)"
            />
            <CompareCard
              title="Saldo Apurado"
              declarado={apuracao.vl_saldo_apurado_declarado}
              calculado={apuracao.vl_saldo_apurado_calc}
              hint="Débitos − Créditos. Valor positivo = ICMS a recolher."
            />
          </div>
        </>
      )}

      <Card className="border-slate-800 bg-slate-900">
        <CardHeader>
          <CardTitle className="text-base text-slate-100">
            Divergências relacionadas à apuração ({localFindings.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {localFindings.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Nenhuma divergência nessa categoria ✓
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-slate-800 hover:bg-transparent">
                  <TableHead className="text-slate-400">Sev.</TableHead>
                  <TableHead className="text-slate-400">Status</TableHead>
                  <TableHead className="text-slate-400">Registro</TableHead>
                  <TableHead className="text-slate-400">Campo</TableHead>
                  <TableHead className="text-slate-400">Descrição</TableHead>
                  <TableHead className="text-right text-slate-400">Impacto</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {localFindings.map((f) => (
                  <TableRow
                    key={f.id}
                    className="cursor-pointer border-slate-800 hover:bg-slate-800/40"
                    onClick={() => setSelected(f)}
                  >
                    <TableCell>
                      <Badge className={SEV_BADGE[f.severidade]}>{f.severidade}</Badge>
                    </TableCell>
                    <TableCell>
                      <FindingStatusBadge status={f.status} metadata={f.metadata} />
                    </TableCell>
                    <TableCell className="font-mono text-xs text-slate-300">
                      {f.registro ?? "—"}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-slate-400">
                      {f.campo ?? "—"}
                    </TableCell>
                    <TableCell className="max-w-xl text-sm text-slate-200">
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
        finding={selected}
        jobId={jobId}
        open={!!selected}
        onOpenChange={(o) => !o && setSelected(null)}
      />
    </div>
  );
}
