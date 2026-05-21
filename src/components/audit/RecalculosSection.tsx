import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { fmtBRL } from "@/lib/format";
import type { AuditReport } from "@/types/audit-report";

interface Row {
  metrica: string;
  calc: number | null;
  decl: number | null;
  diff: number | null;
}

function Declared({ v }: { v: number | null }) {
  if (v == null) {
    return (
      <span className="flex items-center gap-2">
        <span>—</span>
        <Badge variant="secondary" className="bg-slate-700 text-slate-300">não informado</Badge>
      </span>
    );
  }
  return <span className="font-mono">{fmtBRL(v)}</span>;
}

function Diff({ v }: { v: number | null }) {
  const zero = v == null || v === 0;
  return (
    <Badge className={zero ? "bg-green-600 text-white" : "bg-red-600 text-white"}>
      {v == null ? "—" : fmtBRL(v)}
    </Badge>
  );
}

export function RecalculosSection({ recalculos }: { recalculos: AuditReport["recalculos"] }) {
  const r = recalculos;
  const rows: Row[] = [
    { metrica: "E110 Débito ICMS", calc: r.e110.debito_calculado, decl: r.e110.debito_declarado, diff: r.e110.diff_debito },
    { metrica: "E110 Crédito ICMS", calc: r.e110.credito_calculado, decl: r.e110.credito_declarado, diff: r.e110.diff_credito },
    { metrica: "E110 Saldo ICMS", calc: r.e110.saldo_calculado, decl: r.e110.saldo_declarado, diff: null },
    { metrica: "E210 Retenção ST", calc: r.e210.retencao_calculada, decl: r.e210.retencao_declarada, diff: r.e210.diff },
  ];
  return (
    <Card className="border-slate-800 bg-slate-900">
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow className="border-slate-800"><TableHead>Métrica</TableHead><TableHead className="text-right">Calculado</TableHead><TableHead className="text-right">Declarado</TableHead><TableHead className="text-right">Diferença</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.metrica} className="border-slate-800">
                <TableCell className="text-slate-200">{row.metrica}</TableCell>
                <TableCell className="text-right font-mono text-slate-100">{row.calc != null ? fmtBRL(row.calc) : "—"}</TableCell>
                <TableCell className="text-right text-slate-200"><Declared v={row.decl} /></TableCell>
                <TableCell className="text-right"><Diff v={row.diff} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
