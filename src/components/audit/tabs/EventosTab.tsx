import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { Mail } from "lucide-react";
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
import { fetchXmlEventos, type XmlEvento } from "@/lib/queries";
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

const EVENTO_BADGE: Record<string, string> = {
  cancelamento: "border-red-700 text-red-300",
  cce: "border-blue-700 text-blue-300",
  manifestacao_ciencia: "border-slate-700 text-slate-300",
  manifestacao_confirmada: "border-emerald-700 text-emerald-300",
  manifestacao_desconhecida: "border-amber-700 text-amber-300",
  manifestacao_nao_realizada: "border-amber-700 text-amber-300",
  epec: "border-violet-700 text-violet-300",
  outro: "border-slate-700 text-slate-300",
};

interface Props {
  jobId: string;
  findings: Finding[];
}

export function EventosTab({ jobId, findings }: Props) {
  const [eventos, setEventos] = useState<XmlEvento[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Finding | null>(null);

  useEffect(() => {
    let cancel = false;
    setEventos(null);
    (async () => {
      try {
        const data = await fetchXmlEventos(jobId);
        if (!cancel) setEventos(data);
      } catch (e) {
        if (!cancel) setError(friendlyError(e));
      }
    })();
    return () => {
      cancel = true;
    };
  }, [jobId]);

  const eventosFindings = useMemo(
    () => findings.filter((f) => grupoDoFinding(f.categoria, f.registro, f.campo) === "eventos"),
    [findings],
  );

  const eventosPorTipo = useMemo(() => {
    const out: Record<string, number> = {};
    for (const e of eventos ?? []) {
      out[e.tp_evento] = (out[e.tp_evento] ?? 0) + 1;
    }
    return out;
  }, [eventos]);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Mail className="h-5 w-5 text-pink-300" />
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Eventos NF-e</h2>
          <p className="text-xs text-slate-400">
            Carta de Correção, Manifestação do Destinatário, Cancelamento e demais eventos da SEFAZ.
          </p>
        </div>
      </div>

      {/* Distribuição por tipo */}
      {eventos && eventos.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-4">
          {Object.entries(eventosPorTipo).map(([tipo, qtd]) => (
            <Card key={tipo} className="border-slate-800 bg-slate-900">
              <CardContent className="p-4">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">
                  {EVENTO_LABEL[tipo] ?? tipo}
                </div>
                <div className="mt-1 text-2xl font-bold text-slate-100">{qtd}</div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card className="border-slate-800 bg-slate-900">
        <CardHeader>
          <CardTitle className="text-base text-slate-100">
            Eventos registrados ({eventos?.length ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {error ? (
            <div className="p-6 text-sm text-red-300">{error}</div>
          ) : eventos === null ? (
            <div className="space-y-2 p-4">
              <Skeleton className="h-10 w-full bg-slate-800" />
              <Skeleton className="h-10 w-full bg-slate-800" />
            </div>
          ) : eventos.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Nenhum evento NF-e foi ingerido neste job.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-slate-800 hover:bg-transparent">
                  <TableHead className="text-slate-400">Nota</TableHead>
                  <TableHead className="text-slate-400">Tipo</TableHead>
                  <TableHead className="text-slate-400">Cód.</TableHead>
                  <TableHead className="text-slate-400">Data</TableHead>
                  <TableHead className="text-slate-400">Protocolo</TableHead>
                  <TableHead className="text-slate-400">Justificativa / Correção</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {eventos.map((e) => (
                  <TableRow key={e.id} className="border-slate-800 hover:bg-slate-800/40">
                    <TableCell>
                      <NotaReference chave={e.chave} compact />
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={EVENTO_BADGE[e.tp_evento] ?? "border-slate-700 text-slate-300"}>
                        {EVENTO_LABEL[e.tp_evento] ?? e.tp_evento}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-slate-400">
                      {e.cod_evento}
                    </TableCell>
                    <TableCell className="text-xs text-slate-400">
                      {e.dh_evento ? format(new Date(e.dh_evento), "dd/MM/yyyy HH:mm") : "—"}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-slate-400">
                      {e.protocolo ?? "—"}
                    </TableCell>
                    <TableCell className="max-w-md text-xs text-slate-300">
                      <span className="line-clamp-2">{e.x_correcao ?? e.x_just ?? "—"}</span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {eventosFindings.length > 0 && (
        <Card className="border-slate-800 bg-slate-900">
          <CardHeader>
            <CardTitle className="text-base text-slate-100">
              Findings relacionados a eventos ({eventosFindings.length})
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
                {eventosFindings.map((f) => (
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
