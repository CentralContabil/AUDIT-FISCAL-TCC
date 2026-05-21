import { useState, type ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtBRL } from "@/lib/format";
import type { AuditReport } from "@/types/audit-report";

function Section({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const empty = count === 0;
  return (
    <Card className="border-slate-800 bg-slate-900">
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger asChild>
          <button
            type="button"
            disabled={empty}
            className="flex w-full items-center justify-between p-4 text-left disabled:cursor-default"
          >
            <span className="font-medium text-slate-100">
              {title} ({count})
            </span>
            {empty ? (
              <Badge className="bg-green-600 text-white">Nenhum encontrado ✓</Badge>
            ) : (
              <ChevronDown className={cn("h-4 w-4 text-slate-400 transition-transform", open && "rotate-180")} />
            )}
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="p-0">{children}</CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}

export function DocsAusentesSection({ docs }: { docs: AuditReport["documentos_ausentes"] }) {
  return (
    <div className="space-y-3">
      <Section title="XMLs sem SPED" count={docs.xml_sem_sped.length}>
        <Table>
          <TableHeader>
            <TableRow className="border-slate-800"><TableHead>Chave</TableHead><TableHead>Modelo</TableHead><TableHead>Número</TableHead><TableHead>Emitente</TableHead><TableHead className="text-right">VNF</TableHead><TableHead>Data emissão</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {docs.xml_sem_sped.map((d) => (
              <TableRow key={d.chave} className="border-slate-800">
                <TableCell className="font-mono text-xs text-slate-400">{d.chave.slice(0, 12)}…{d.chave.slice(-6)}</TableCell>
                <TableCell>{d.modelo}</TableCell>
                <TableCell>{d.numero}</TableCell>
                <TableCell className="text-slate-300">{d.emit_xnome}</TableCell>
                <TableCell className="text-right font-mono">{fmtBRL(d.vnf)}</TableCell>
                <TableCell>{d.dh_emi}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>
      <Section title="SPED sem XML" count={docs.sped_sem_xml.length}>
        <Table>
          <TableHeader>
            <TableRow className="border-slate-800"><TableHead>Chave</TableHead><TableHead>Modelo</TableHead><TableHead>Núm doc</TableHead><TableHead>Série</TableHead><TableHead>Data</TableHead><TableHead className="text-right">Valor</TableHead><TableHead>Cod sit</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {docs.sped_sem_xml.map((d) => (
              <TableRow key={`${d.chave}-${d.num_doc}`} className="border-slate-800">
                <TableCell className="font-mono text-xs text-slate-400">{d.chave?.slice(0, 12)}…{d.chave?.slice(-6)}</TableCell>
                <TableCell>{d.modelo}</TableCell>
                <TableCell>{d.num_doc}</TableCell>
                <TableCell>{d.ser}</TableCell>
                <TableCell>{d.dt_doc}</TableCell>
                <TableCell className="text-right font-mono">{fmtBRL(d.vl_doc)}</TableCell>
                <TableCell>{d.cod_sit}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>
      <Section title="Cancelados escriturados" count={docs.cancelados_escriturados.length}>
        <Table>
          <TableHeader>
            <TableRow className="border-slate-800"><TableHead>Chave</TableHead><TableHead>Núm doc</TableHead><TableHead>Data</TableHead><TableHead className="text-right">Valor</TableHead><TableHead>Cod sit</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {docs.cancelados_escriturados.map((d) => (
              <TableRow key={`${d.chave}-${d.num_doc}`} className="border-slate-800">
                <TableCell className="font-mono text-xs text-slate-400">{d.chave?.slice(0, 12)}…{d.chave?.slice(-6)}</TableCell>
                <TableCell>{d.num_doc}</TableCell>
                <TableCell>{d.dt_doc}</TableCell>
                <TableCell className="text-right font-mono">{fmtBRL(d.vl_doc)}</TableCell>
                <TableCell>{d.cod_sit}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>
    </div>
  );
}
