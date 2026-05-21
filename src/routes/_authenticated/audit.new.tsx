import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState, useRef } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarIcon, Loader2, FileUp } from "lucide-react";
import { readSped0000FromFile } from "@/lib/sped-parser";
import { toast } from "sonner";
import { db, supabase, STORAGE_BUCKET } from "@/lib/supabase";
import { useAuth } from "@/auth/AuthProvider";
import {
  friendlyError, maskCnpjInput, onlyDigits, UF_LIST,
} from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/audit/new")({
  component: NewAuditPage,
});

const schema = z
  .object({
    cnpj: z.string().refine((v) => onlyDigits(v).length === 14, "CNPJ deve ter 14 dígitos"),
    razao_social: z.string().min(3, "Mínimo de 3 caracteres"),
    uf: z.string().refine((v) => UF_LIST.includes(v as (typeof UF_LIST)[number]), "Selecione uma UF"),
    periodo_ini: z.date({ required_error: "Informe a data inicial" }),
    periodo_fim: z.date({ required_error: "Informe a data final" }),
  })
  .refine((d) => d.periodo_fim >= d.periodo_ini, {
    message: "Data final deve ser igual ou posterior à inicial",
    path: ["periodo_fim"],
  });

type FormValues = z.infer<typeof schema>;

function NewAuditPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [spedFile, setSpedFile] = useState<File | null>(null);
  const spedInputRef = useRef<HTMLInputElement>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { cnpj: "", razao_social: "", uf: "" },
  });

  const handleExtractSped = async (file: File) => {
    try {
      if (file.size > 50 * 1024 * 1024) {
        toast.error("SPED muito grande (máx 50MB).");
        return;
      }
      const data = await readSped0000FromFile(file);
      if (!data) {
        toast.error("Não foi possível ler o registro 0000 deste SPED.");
        return;
      }
      form.setValue("cnpj", maskCnpjInput(data.cnpj), { shouldValidate: true });
      form.setValue("razao_social", data.razao_social, { shouldValidate: true });
      form.setValue("uf", data.uf, { shouldValidate: true });
      form.setValue("periodo_ini", data.periodo_ini, { shouldValidate: true });
      form.setValue("periodo_fim", data.periodo_fim, { shouldValidate: true });
      setSpedFile(file);
      toast.success("Dados extraídos do SPED. O arquivo será enviado ao confirmar.");
    } catch (e) {
      toast.error(friendlyError(e));
    }
  };

  const sanitizeFilename = (name: string) =>
    name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]/g, "_");

  const onSubmit = async (values: FormValues) => {
    setSubmitting(true);
    try {
      const { data, error } = await db()
        .from("jobs")
        .insert({
          cnpj: onlyDigits(values.cnpj),
          razao_social: values.razao_social,
          uf: values.uf,
          periodo_ini: format(values.periodo_ini, "yyyy-MM-dd"),
          periodo_fim: format(values.periodo_fim, "yyyy-MM-dd"),
          sped_type: "EFD_ICMS_IPI",
          status: "pending",
          created_by: user?.email ?? null,
        })
        .select("id")
        .single();
      if (error) throw error;
      const jobId = (data as { id: string }).id;

      if (spedFile) {
        const safe = sanitizeFilename(spedFile.name);
        const { error: upErr } = await supabase.storage
          .from(STORAGE_BUCKET)
          .upload(`jobs/${jobId}/sped/${safe}`, spedFile, { upsert: true });
        if (upErr) {
          toast.error(`SPED não enviado: ${friendlyError(upErr)}`);
        } else {
          await db().from("jobs").update({ qtd_xmls: 0 }).eq("id", jobId);
        }
      }

      toast.success("Auditoria criada.");
      navigate({ to: "/audit/$id", params: { id: jobId } });
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[600px]">
      <Card className="border-slate-800 bg-slate-900">
        <CardHeader>
          <CardTitle className="text-slate-100">Nova auditoria</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
            <div className="rounded-md border border-dashed border-slate-700 bg-slate-950/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-200">Preencher a partir do SPED</p>
                  <p className="text-xs text-slate-400">
                    Lemos o registro 0000 (CNPJ, Razão Social, UF, período) automaticamente.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
                  onClick={() => spedInputRef.current?.click()}
                >
                  <FileUp className="mr-2 h-4 w-4" />
                  Selecionar SPED
                </Button>
                <input
                  ref={spedInputRef}
                  type="file"
                  accept=".txt,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleExtractSped(f);
                    e.target.value = "";
                  }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-slate-200">CNPJ</Label>
              <Controller
                control={form.control}
                name="cnpj"
                render={({ field }) => (
                  <Input
                    placeholder="00.000.000/0000-00"
                    value={field.value}
                    onChange={(e) => field.onChange(maskCnpjInput(e.target.value))}
                    className="bg-slate-950 border-slate-800 font-mono"
                  />
                )}
              />
              {form.formState.errors.cnpj && (
                <p className="text-xs text-red-400">{form.formState.errors.cnpj.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label className="text-slate-200">Razão Social</Label>
              <Input
                {...form.register("razao_social")}
                className="bg-slate-950 border-slate-800"
              />
              {form.formState.errors.razao_social && (
                <p className="text-xs text-red-400">{form.formState.errors.razao_social.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label className="text-slate-200">UF</Label>
              <Controller
                control={form.control}
                name="uf"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="bg-slate-950 border-slate-800">
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent className="bg-slate-900 border-slate-800 text-slate-100">
                      {UF_LIST.map((uf) => (
                        <SelectItem key={uf} value={uf}>{uf}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {form.formState.errors.uf && (
                <p className="text-xs text-red-400">{form.formState.errors.uf.message}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <DateField control={form.control} name="periodo_ini" label="Período Início" error={form.formState.errors.periodo_ini?.message} />
              <DateField control={form.control} name="periodo_fim" label="Período Fim" error={form.formState.errors.periodo_fim?.message} />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button asChild type="button" variant="outline" className="border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800">
                <Link to="/dashboard">Cancelar</Link>
              </Button>
              <Button type="submit" disabled={submitting} className="bg-blue-600 hover:bg-blue-500">
                {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Confirmar
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

function DateField({
  control, name, label, error,
}: {
  control: ReturnType<typeof useForm<FormValues>>["control"];
  name: "periodo_ini" | "periodo_fim";
  label: string;
  error?: string;
}) {
  return (
    <div className="space-y-2">
      <Label className="text-slate-200">{label}</Label>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                className={cn(
                  "w-full justify-start border-slate-800 bg-slate-950 text-left font-normal text-slate-100 hover:bg-slate-900",
                  !field.value && "text-slate-500",
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {field.value ? format(field.value, "dd/MM/yyyy", { locale: ptBR }) : "Selecione"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto border-slate-800 bg-slate-900 p-0" align="start">
              <Calendar
                mode="single"
                selected={field.value}
                onSelect={field.onChange}
                locale={ptBR}
                className={cn("p-3 pointer-events-auto")}
              />
            </PopoverContent>
          </Popover>
        )}
      />
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
