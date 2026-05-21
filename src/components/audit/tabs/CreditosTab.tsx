import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { Wallet, ArrowDown, ArrowUp } from "lucide-react";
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
import { fmtBRL, friendlyError, formatCnpj } from "@/lib/format";
import {
  fetchCreditoSimplesDivergente,
  type CreditoSimplesDivergente,
} from "@/lib/queries";
import type { Finding, Severidade } from "@/types/audit-report";
import { grupoDoFinding } from "@/lib/grupos";
import { NotaReference } from "../NotaReference";
import { FindingDetailModal } from "../FindingDetailModal";
import { FindingStatusBadge } from "../FindingStatusBadge";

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

export function CreditosTab({ jobId, findings }: Props) {
  const [snList, setSnList] = useState<CreditoSimplesDivergente[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Finding | null>(null);

  useEffect(() => {
    let cancel = false;
    setSnList(null);
    (async () => {
      try {
        const data = await fetchCreditoSimplesDivergente(jobId);
        if (!cancel) setSnList(data);
      } catch (e) {
        if (!cancel) setError(friendlyError(e));
      }
    })();
    return () => {
      cancel = true;
    };
  }, [jobId]);

  const creditosFindings = useMemo(
    () => findings.filter((f) => grupoDoFinding(f.categoria, f.registro, f.campo) === "creditos"),
    [findings],
  );

  const totalDiff = (snList ?? []).reduce((s, x) => s + Math.abs(Number(x.diff ?? 0)), 0);
  const totalImpacto = creditosFindings.reduce((s, f) => s + Number(f.impacto_brl ?? 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Wallet className="h-5 w-5 text-emerald-300" />
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Créditos</h2>
          <p className="text-xs text-slate-400">
            Crédito de aquisições do Simples Nacional (LC 123/2006 art. 23) e crédito por uso/consumo.
          </p>
        </div>
      </div>

      {(creditosFindings.length > 0 || (snList && snList.length > 0)) && (
        <div className="grid gap-3 md:grid-cols-2">
          <Card className="border-emerald-900/40 bg-emerald-950/30">
            <CardContent className="space-y-1 p-4 text-sm">
              <div className="text-[10px] uppercase tracking-wider text-emerald-300">
                Divergências mapeadas
              </div>
              <div className="text-2xl font-bold text-emerald-200">
                {creditosFindings.length}
              </div>
              <div className="text-xs text-emerald-300/80">
                Impacto fiscal: {fmtBRL(totalImpacto)}
              </div>
            </CardContent>
          </Card>
          <Card className="border-slate-800 bg-slate-900">
            <CardContent className="space-y-1 p-4 text-sm">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">
                Diferença total (SN)
              </div>
              <div className="text-2xl font-bold text-slate-100">{fmtBRL(totalDiff)}</div>
              <div className="text-xs text-slate-400">
                {snList?.length ?? 0} notas com divergência de crédito SN
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <Card className="border-slate-800 bg-slate-900">
        <CardHeader>
          <CardTitle className="text-base text-slate-100">
            Crédito SN — escriturado × destacado em XML
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {error ? (
            <div className="p-6 text-sm text-red-300">{error}</div>
          ) : snList === null ? (
            <div className="space-y-2 p-4">
              <Skeleton className="h-10 w-full bg-slate-800" />
              <Skeleton className="h-10 w-full bg-slate-800" />
            </div>
          ) : snList.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Nenhuma divergência de crédito SN ✓
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-slate-800 hover:bg-transparent">
                  <TableHead className="text-slate-400">Nota</TableHead>
                  <TableHead className="text-slate-400">Data</TableHead>
                  <TableHead className="text-slate-400">Emitente</TableHead>
                  <TableHead className="text-right text-slate-400">SPED</TableHead>
                  <TableHead className="text-right text-slate-400">XML</TableHead>
                  <TableHead className="text-right text-slate-400">Diferença</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {snList.map((c) => {
                  const sentido = c.diff < 0 ? "menor" : "maior";
                  const SentidoIcon = c.diff < 0 ? ArrowDown : ArrowUp;
                  return (
                    <TableRow key={c.chave} className="border-slate-800 hover:bg-slate-800/40">
                      <TableCell>
                        <NotaReference numero={c.num_doc} chave={c.chave} />
                      </TableCell>
                      <TableCell className="text-xs text-slate-400">
                        {c.dt_doc ? format(new Date(c.dt_doc), "dd/MM/yyyy") : "—"}
                      </TableCell>
                      <TableCell className="max-w-[240px] text-sm">
                        <div className="truncate text-slate-200">{c.emit_xnome ?? "—"}</div>
                        <div className="font-mono text-[10px] text-slate-500">
                          {c.emit_cnpj ? formatCnpj(c.emit_cnpj) : "—"} ·
                          CRT {c.emit_crt ?? "—"}
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-slate-300">
                        {fmtBRL(c.sped_vl_icms)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-slate-300">
                        {fmtBRL(c.xml_vcred_icms_sn)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-slate-100">
                        <div className="inline-flex items-center gap-1">
                          <SentidoIcon
                            className={`h-3 w-3 ${
                              c.diff < 0 ? "text-amber-400" : "text-red-400"
                            }`}
                          />
                          {fmtBRL(Math.abs(c.diff))}
                          <span className="ml-1 text-[10px] text-slate-500">
                            (creditou {sentido})
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {creditosFindings.length > 0 && (
        <Card className="border-slate-800 bg-slate-900">
          <CardHeader>
            <CardTitle className="text-base text-slate-100">
              Findings de créditos ({creditosFindings.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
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
                {creditosFindings.map((f) => (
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
                    <TableCell className="text-xs text-slate-300">{f.categoria}</TableCell>
                    <TableCell>
                      <NotaReference chave={f.chave ?? null} compact />
                    </TableCell>
                    <TableCell className="max-w-xl text-sm text-slate-200">
                      <span className="line-clamp-2">{f.descricao}</span>
                    </TableCell>
                    <TableCell className="text-right font-mono text-slate-100">
                      {fmtBRL(f.impacto_brl)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <FindingDetailModal
        finding={selected}
        jobId={jobId}
        open={!!selected}
        onOpenChange={(o) => !o && setSelected(null)}
      />
    </div>
  );
}
