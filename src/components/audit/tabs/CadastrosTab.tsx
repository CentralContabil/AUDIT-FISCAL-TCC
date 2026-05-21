import { useMemo, useState } from "react";
import { ClipboardList, Tag, Users } from "lucide-react";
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
import { fmtBRL } from "@/lib/format";
import type { Finding, Severidade } from "@/types/audit-report";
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

export function CadastrosTab({ jobId, findings }: Props) {
  const [selected, setSelected] = useState<Finding | null>(null);

  const ncmFindings = useMemo(
    () => findings.filter((f) => f.categoria === "ncm" || f.registro === "0200"),
    [findings],
  );
  const participantesFindings = useMemo(
    () =>
      findings.filter(
        (f) =>
          f.registro === "0150" ||
          (f.campo ?? "").toLowerCase().includes("cnpj") ||
          (f.campo ?? "").toLowerCase().includes("cpf"),
      ),
    [findings],
  );
  const cstFindings = useMemo(
    () => findings.filter((f) => f.registro === "C170" && (f.campo ?? "").toLowerCase().includes("cst")),
    [findings],
  );

  const total = ncmFindings.length + participantesFindings.length + cstFindings.length;
  const impacto = [...ncmFindings, ...participantesFindings, ...cstFindings].reduce(
    (s, f) => s + Number(f.impacto_brl ?? 0),
    0,
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <ClipboardList className="h-5 w-5 text-sky-300" />
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Cadastros</h2>
          <p className="text-xs text-slate-400">
            NCM (Bloco 0 / 0200), participantes (0150) e CST × CRT do emitente.
          </p>
        </div>
      </div>

      {total > 0 && (
        <Card className="border-sky-900/40 bg-sky-950/30">
          <CardContent className="flex items-center justify-between gap-4 p-4 text-sm">
            <div>
              <div className="font-semibold text-sky-200">
                {total} divergência{total === 1 ? "" : "s"} de cadastro
              </div>
              <div className="text-xs text-sky-300/80">Impacto estimado: {fmtBRL(impacto)}</div>
            </div>
          </CardContent>
        </Card>
      )}

      <FindingsTable
        title="NCM inválido ou ausente"
        icon={<Tag className="h-4 w-4 text-sky-300" />}
        rows={ncmFindings}
        refLabel="Cód. Item"
        refExtractor={(f) => extractCodFromDescricao(f.descricao, "Item")}
        valorLabel="NCM informado"
        valorAccessor={(f) => f.valor_sped ?? "—"}
        emptyText="Nenhuma divergência de NCM ✓"
        onSelect={setSelected}
      />

      <FindingsTable
        title="Participantes (0150)"
        icon={<Users className="h-4 w-4 text-sky-300" />}
        rows={participantesFindings}
        refLabel="Cód. Part."
        refExtractor={(f) => extractCodFromDescricao(f.descricao, "Participante")}
        valorLabel="Campo"
        valorAccessor={(f) => f.campo ?? "—"}
        emptyText="Nenhuma divergência de participante ✓"
        onSelect={setSelected}
      />

      {cstFindings.length > 0 && (
        <FindingsTable
          title="CST × CRT (emitente)"
          icon={<Tag className="h-4 w-4 text-sky-300" />}
          rows={cstFindings}
          valorLabel="CST informado"
          valorAccessor={(f) => f.valor_sped ?? f.valor_xml ?? "—"}
          emptyText="—"
          onSelect={setSelected}
        />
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

interface TableProps {
  title: string;
  icon: React.ReactNode;
  rows: Finding[];
  valorLabel: string;
  valorAccessor: (f: Finding) => string;
  refLabel?: string; // ex: "Cód. Item", "Cód. Part."
  refExtractor?: (f: Finding) => string;
  emptyText: string;
  onSelect: (f: Finding) => void;
}

function extractCodFromDescricao(desc: string, prefix: string): string {
  const re = new RegExp(`${prefix}\\s+(\\S+)`, "i");
  const m = (desc ?? "").match(re);
  return m ? m[1] : "—";
}

function FindingsTable({ title, icon, rows, valorLabel, valorAccessor, refLabel, refExtractor, emptyText, onSelect }: TableProps) {
  return (
    <Card className="border-slate-800 bg-slate-900">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base text-slate-100">
          {icon}
          {title} ({rows.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">{emptyText}</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="border-slate-800 hover:bg-transparent">
                <TableHead className="text-slate-400">Sev.</TableHead>
                <TableHead className="text-slate-400">Status</TableHead>
                {refLabel && <TableHead className="text-slate-400">{refLabel}</TableHead>}
                <TableHead className="text-slate-400">{valorLabel}</TableHead>
                <TableHead className="text-slate-400">Descrição</TableHead>
                <TableHead className="text-right text-slate-400">Impacto</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((f) => (
                <TableRow
                  key={f.id}
                  className="cursor-pointer border-slate-800 hover:bg-slate-800/40"
                  onClick={() => onSelect(f)}
                >
                  <TableCell>
                    <Badge className={SEV_BADGE[f.severidade]}>{f.severidade}</Badge>
                  </TableCell>
                  <TableCell>
                    <FindingStatusBadge status={f.status} metadata={f.metadata} />
                  </TableCell>
                  {refLabel && refExtractor && (
                    <TableCell className="font-mono text-xs text-slate-200">
                      {refExtractor(f)}
                    </TableCell>
                  )}
                  <TableCell className="font-mono text-xs text-slate-300">
                    {valorAccessor(f)}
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
        )}
      </CardContent>
    </Card>
  );
}
