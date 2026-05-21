import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase, STORAGE_BUCKET } from "@/lib/supabase";
import { friendlyError } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Collapsible, CollapsibleContent, CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronDown, Loader2, Upload, FileText, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface DropzoneProps {
  jobId: string;
  subfolder: "sped" | "xmls" | "eventos";
  title: string;
  description: string;
  accept: string;
  acceptedExtensions: string[];
  maxFileSizeMB: number;
  multiple: boolean;
  maxFiles?: number;
  /** se true, deleta o existente antes de subir (para SPED único) */
  replaceExisting?: boolean;
  onChanged?: (count: number) => void;
  /** chamado com os arquivos válidos antes do upload */
  onFilesAccepted?: (files: File[]) => void | Promise<void>;
}

interface StorageFile {
  name: string;
  size: number | null;
}

const BATCH = 50;

const sanitizeFilename = (name: string) =>
  name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]/g, "_");

export function Dropzone(props: DropzoneProps) {
  const {
    jobId, subfolder, title, description, accept, acceptedExtensions,
    maxFileSizeMB, multiple, maxFiles, replaceExisting, onChanged, onFilesAccepted,
  } = props;

  const [files, setFiles] = useState<StorageFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [dragActive, setDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const path = `jobs/${jobId}/${subfolder}`;

  const refresh = useCallback(async () => {
    setLoading(true);
    const PAGE = 1000;
    const all: StorageFile[] = [];
    let offset = 0;
    try {
      while (true) {
        const { data, error } = await supabase.storage
          .from(STORAGE_BUCKET)
          .list(path, { limit: PAGE, offset });
        if (error) throw error;
        const page = (data ?? []).filter((f) => f.name && !f.name.endsWith("/"));
        all.push(...page.map((f) => ({ name: f.name, size: f.metadata?.size ?? null })));
        if (page.length < PAGE) break;
        offset += PAGE;
        if (offset >= 10000) break;
      }
      setFiles(all);
      onChanged?.(all.length);
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }, [path, onChanged]);

  useEffect(() => { void refresh(); }, [refresh]);

  const validateFiles = (incoming: File[]): File[] => {
    const valid: File[] = [];
    for (const f of incoming) {
      const ext = "." + (f.name.split(".").pop() ?? "").toLowerCase();
      if (!acceptedExtensions.includes(ext)) {
        toast.error(`Extensão inválida: ${f.name}`);
        continue;
      }
      if (f.size > maxFileSizeMB * 1024 * 1024) {
        toast.error(`Arquivo muito grande (máx ${maxFileSizeMB}MB): ${f.name}`);
        continue;
      }
      valid.push(f);
    }
    return valid;
  };

  const handleUpload = async (incoming: File[]) => {
    const list = validateFiles(incoming);
    if (list.length === 0) return;
    if (!multiple && list.length > 1) {
      toast.error("Apenas 1 arquivo permitido neste campo.");
      return;
    }
    if (maxFiles && files.length + list.length > maxFiles) {
      toast.error(`Limite de ${maxFiles} arquivos.`);
      return;
    }

    setUploading(true);
    setProgress({ done: 0, total: list.length });

    if (onFilesAccepted) {
      try { await onFilesAccepted(list); } catch { /* já tratado no callback */ }
    }

    try {
      // Para SPED único, deletar existentes antes
      if (replaceExisting && files.length > 0) {
        const toRemove = files.map((f) => `${path}/${f.name}`);
        await supabase.storage.from(STORAGE_BUCKET).remove(toRemove);
      }

      let done = 0;
      let failed = 0;
      for (let i = 0; i < list.length; i += BATCH) {
        const chunk = list.slice(i, i + BATCH);
        const results = await Promise.all(
          chunk.map(async (file) => {
            const safeName = sanitizeFilename(file.name);
            const { error } = await supabase.storage
              .from(STORAGE_BUCKET)
              .upload(`${path}/${safeName}`, file, { upsert: false });
            return { name: file.name, error };
          }),
        );
        for (const r of results) {
          done += 1;
          if (r.error) {
            failed += 1;
            toast.error(`${r.name}: ${friendlyError(r.error)}`);
          }
        }
        setProgress({ done, total: list.length });
      }
      if (failed === 0) toast.success(`${done} arquivo(s) enviado(s).`);
      else toast.message(`${done - failed} enviado(s), ${failed} com erro.`);
      await refresh();
    } finally {
      setUploading(false);
      setProgress({ done: 0, total: 0 });
    }
  };

  const handleDelete = async (name: string) => {
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .remove([`${path}/${name}`]);
    if (error) {
      toast.error(friendlyError(error));
      return;
    }
    toast.success("Arquivo removido.");
    await refresh();
  };

  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="flex flex-col rounded-lg border border-slate-800 bg-slate-900 p-6">
      <div className="mb-4">
        <h3 className="text-base font-semibold text-slate-100">{title}</h3>
        <p className="text-xs text-slate-400">{description}</p>
      </div>

      <div
        onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          if (uploading) return;
          handleUpload(Array.from(e.dataTransfer.files));
        }}
        onClick={() => !uploading && inputRef.current?.click()}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed p-6 text-center transition",
          dragActive
            ? "border-blue-500 bg-blue-500/5"
            : "border-slate-700 hover:border-slate-600 hover:bg-slate-800/40",
          uploading && "pointer-events-none opacity-60",
        )}
      >
        <Upload className="mb-2 h-6 w-6 text-slate-400" />
        <p className="text-sm text-slate-300">
          Arraste e solte ou <span className="text-blue-400">clique para selecionar</span>
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {acceptedExtensions.join(", ")} · até {maxFileSizeMB}MB
        </p>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          className="hidden"
          onChange={(e) => {
            if (e.target.files) handleUpload(Array.from(e.target.files));
            e.target.value = "";
          }}
        />
      </div>

      {uploading && (
        <div className="mt-4 space-y-2">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <Loader2 className="h-3 w-3 animate-spin" />
            {progress.done} / {progress.total} enviados ({pct}%)
          </div>
          <Progress value={pct} className="h-2 bg-slate-800" />
        </div>
      )}

      <div className="mt-4 text-xs text-slate-400">
        {loading ? "Carregando..." : `${files.length} arquivo(s) enviado(s)`}
      </div>

      {files.length > 0 && (
        <Collapsible className="mt-2">
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="h-8 px-2 text-slate-300 hover:bg-slate-800">
              <ChevronDown className="mr-1 h-4 w-4" /> Ver lista
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2 max-h-48 space-y-1 overflow-y-auto rounded-md border border-slate-800 bg-slate-950 p-2">
            {files.map((f) => (
              <div key={f.name} className="flex items-center justify-between gap-2 rounded px-2 py-1 hover:bg-slate-900">
                <div className="flex min-w-0 items-center gap-2">
                  <FileText className="h-3 w-3 shrink-0 text-slate-500" />
                  <span className="truncate text-xs text-slate-300">{f.name}</span>
                </div>
                <button
                  onClick={() => handleDelete(f.name)}
                  className="text-slate-500 hover:text-red-400"
                  aria-label="Remover"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  );
}
