import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { XCircle, AlertTriangle } from "lucide-react";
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
  fetchCancelamentosVigentes,
  type CancXmlVigente,
} from "@/lib/queries";
import type { Finding, Severidade } from "@/types/audit-report";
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

const COD_SIT_LABEL: Record<string, string> = {
  "00": "Normal",
  "01": "Extemporâneo",
  "02": "Cancelado",
  "03": "Cancelado extemporâneo",
  "04": "Denegado",
  "05": "Numeração inutilizada",
  "06": "Complementar",
  "07": "Complementar extemporâneo",
  "08": "Regime especial",
};

interface Props {
  jobId: string;
  findings: Finding[];
}

export function CancelamentosTab({ jobId, findings }: Props) {
  const [vigentes, setVigentes] = useState<CancXmlVigente[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Finding | null>(null);

  useEffect(() => {
    let cancel = false;
    setVigentes(null);
    (async () => {
      try {
        const list = await fetchCancelamentosVigentes(jobId);
        if (!cancel) setVigentes(list);
      } catch (e) {
        if (!cancel) setError(friendlyError(e));
      }
    })();
    return () => {
      cancel = true;
    };
  }, [jobId]);

  const localFindings = useMemo(
    () => findings.filter((f) => f.categoria === "cancelamento_irregular"),
    [findings],
  );

  const totalImpacto = localFindings.reduce(
    (s, f) => s + Number(f.impacto_brl ?? 0),
    0,
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <XCircle className="h-5 w-5 text-amber-300" />
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Cancelamentos irregulares</h2>
          <p className="text-xs text-slate-400">
            Notas marcadas como canceladas no SPED (cod_sit=02/03/05) mas com XML autorizado na SEFAZ sem evento de cancelamento.
          </p>
        </div>
      </div>

      {localFindings.length > 0 && (
        <Card className="border-red-900/60 bg-red-950/30">
          <CardContent className="flex items-center gap-3 p-4">
            <AlertTriangle className="h-5 w-5 shrink-0 text-red-400" />
            <div className="text-sm">
              <div className="font-semibold text-red-200">
                {localFindings.length} {localFindings.length === 1 ? "nota" : "notas"} com cancelamento irregular
              </div>
              <div className="text-xs text-red-300/80">
                Risco fiscal estimado: {fmtBRL(totalImpacto)}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="border-slate-800 bg-slate-900">
        <CardHeader>
          <CardTitle className="text-base text-slate-100">
            SPED diz cancelado, XML diz autorizado
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {error ? (
            <div className="p-6 text-sm text-red-300">{error}</div>
          ) : vigentes === null ? (
            <div className="space-y-2 p-4">
              <Skeleton className="h-10 w-full bg-slate-800" />
              <Skeleton className="h-10 w-full bg-slate-800" />
              <Skeleton className="h-10 w-full bg-slate-800" />
            </div>
          ) : vigentes.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Nenhuma divergência de cancelamento ✓
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-slate-800 hover:bg-transparent">
                  <TableHead className="text-slate-400">Nota</TableHead>
                  <TableHead className="text-slate-400">Data</TableHead>
                  <TableHead className="text-slate-400">SPED (cod_sit)</TableHead>
                  <TableHead className="text-slate-400">XML</TableHead>
                  <TableHead className="text-slate-400">Eventos</TableHead>
                  <TableHead className="text-right text-slate-400">Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vigentes.map((v) => (
                  <TableRow key={v.chave} className="border-slate-800 hover:bg-slate-800/40">
                    <TableCell>
                      <NotaReference numero={v.num_doc} chave={v.chave} />
                    </TableCell>
                    <TableCell className="text-xs text-slate-400">
                      {v.dt_doc ? format(new Date(v.dt_doc), "dd/MM/yyyy") : "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="border-red-700 text-red-300">
                        {v.sped_cod_sit} · {COD_SIT_LABEL[v.sped_cod_sit] ?? "?"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="border-emerald-700 text-emerald-300">
                        {v.xml_status} {v.xml_prot_cstat ? `(${v.xml_prot_cstat})` : ""}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center text-sm">
                      {v.qtd_eventos_xml === 0 ? (
                        <span className="text-red-400">Nenhum</span>
                      ) : (
                        <span className="text-slate-300">{v.qtd_eventos_xml}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono text-slate-100">
                      {fmtBRL(v.vl_doc)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {localFindings.length > 0 && (
        <Card className="border-slate-800 bg-slate-900">
          <CardHeader>
            <CardTitle className="text-base text-slate-100">
              Findings associados ({localFindings.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="border-slate-800 hover:bg-transparent">
                  <TableHead className="text-slate-400">Sev.</TableHead>
                  <TableHead className="text-slate-400">Status</TableHead>
                  <TableHead className="text-slate-400">Referência</TableHead>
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
