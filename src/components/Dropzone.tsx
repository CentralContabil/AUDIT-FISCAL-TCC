import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase, STORAGE_BUCKET } from "@/lib/supabase";
import { friendlyError } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Collapsible, CollapsibleContent, CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronDown, Loader2, Upload, FileText, Trash2, CheckCircle2, Pencil } from "lucide-react";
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
  /** se true, mostra botão extra "selecionar pasta" e varre subpastas no drag-and-drop, ignorando arquivos com extensão diferente sem avisar */
  allowDirectory?: boolean;
  /** se true, mostra view compacta (verde, "enviado") quando há ≥1 arquivo; botão Editar volta pro modo upload */
  compactWhenFilled?: boolean;
  onChanged?: (count: number) => void;
  /** chamado com os arquivos válidos antes do upload */
  onFilesAccepted?: (files: File[]) => void | Promise<void>;
}

interface FileSystemEntryLike {
  isFile: boolean;
  isDirectory: boolean;
  file?: (cb: (f: File) => void) => void;
  createReader?: () => { readEntries: (cb: (entries: FileSystemEntryLike[]) => void) => void };
}

async function traverseEntry(entry: FileSystemEntryLike, out: File[]): Promise<void> {
  if (entry.isFile && entry.file) {
    const f = await new Promise<File>((res) => entry.file!(res));
    out.push(f);
    return;
  }
  if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader();
    while (true) {
      const batch = await new Promise<FileSystemEntryLike[]>((res) =>
        reader.readEntries(res),
      );
      if (batch.length === 0) break;
      for (const e of batch) await traverseEntry(e, out);
    }
  }
}

async function gatherFilesFromDataTransfer(dt: DataTransfer): Promise<File[]> {
  const items = dt.items;
  const hasEntries = items && Array.from(items).some(
    (it) => typeof (it as DataTransferItem & { webkitGetAsEntry?: unknown }).webkitGetAsEntry === "function",
  );
  if (!hasEntries) return Array.from(dt.files);
  const all: File[] = [];
  for (let i = 0; i < items.length; i++) {
    const entry = (items[i] as DataTransferItem & { webkitGetAsEntry?: () => FileSystemEntryLike | null }).webkitGetAsEntry?.();
    if (entry) await traverseEntry(entry, all);
  }
  return all;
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
    maxFileSizeMB, multiple, maxFiles, replaceExisting, allowDirectory, compactWhenFilled, onChanged, onFilesAccepted,
  } = props;

  const [files, setFiles] = useState<StorageFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [dragActive, setDragActive] = useState(false);
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const dirInputRef = useRef<HTMLInputElement>(null);
  const showCompact = compactWhenFilled && files.length > 0 && !editing && !uploading;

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

  const validateFiles = (incoming: File[]): { valid: File[]; skippedExt: number } => {
    const valid: File[] = [];
    let skippedExt = 0;
    for (const f of incoming) {
      const ext = "." + (f.name.split(".").pop() ?? "").toLowerCase();
      if (!acceptedExtensions.includes(ext)) {
        // Quando selecionar pasta, ignorar silenciosamente (esperado ter outros arquivos).
        // Quando arquivos individuais, avisar ainda.
        if (allowDirectory) skippedExt += 1;
        else toast.error(`Extensão inválida: ${f.name}`);
        continue;
      }
      if (f.size > maxFileSizeMB * 1024 * 1024) {
        toast.error(`Arquivo muito grande (máx ${maxFileSizeMB}MB): ${f.name}`);
        continue;
      }
      valid.push(f);
    }
    return { valid, skippedExt };
  };

  const handleUpload = async (incoming: File[]) => {
    const { valid: list, skippedExt } = validateFiles(incoming);
    if (skippedExt > 0 && allowDirectory) {
      toast.message(`${skippedExt} arquivo(s) não-${acceptedExtensions.join("/")} ignorado(s).`);
    }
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

  const handleClearAll = async () => {
    if (files.length === 0) return;
    const ok = window.confirm(
      `Remover TODOS os ${files.length} arquivo(s) de "${title}"?\n\nEssa ação não pode ser desfeita.`,
    );
    if (!ok) return;
    setUploading(true);
    setProgress({ done: 0, total: files.length });
    try {
      const REMOVE_BATCH = 100;
      const all = files.map((f) => `${path}/${f.name}`);
      let done = 0;
      let failed = 0;
      for (let i = 0; i < all.length; i += REMOVE_BATCH) {
        const chunk = all.slice(i, i + REMOVE_BATCH);
        const { error } = await supabase.storage.from(STORAGE_BUCKET).remove(chunk);
        if (error) {
          failed += chunk.length;
          toast.error(friendlyError(error));
        }
        done += chunk.length;
        setProgress({ done, total: all.length });
      }
      if (failed === 0) toast.success(`${done} arquivo(s) removido(s).`);
      else toast.message(`${done - failed} removido(s), ${failed} com erro.`);
      await refresh();
    } finally {
      setUploading(false);
      setProgress({ done: 0, total: 0 });
    }
  };

  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  if (showCompact) {
    const f = files[0];
    const sizeKB = f.size ? Math.round(f.size / 1024) : null;
    return (
      <div className="flex h-full flex-col rounded-lg border border-emerald-700/40 bg-emerald-950/30 p-6">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-slate-100">{title}</h3>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setEditing(true)}
            className="h-7 px-2 text-slate-300 hover:bg-slate-800"
          >
            <Pencil className="mr-1 h-3 w-3" /> Editar
          </Button>
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-md border border-emerald-700/30 bg-emerald-900/20 px-4 py-6 text-center">
          <CheckCircle2 className="h-10 w-10 text-emerald-400" />
          <div className="min-w-0 max-w-full">
            <div className="truncate text-sm font-medium text-emerald-100">{f.name}</div>
            <div className="mt-1 text-xs text-emerald-200/70">
              {files.length > 1 ? `${files.length} arquivos enviados` : `Enviado${sizeKB !== null ? ` · ${sizeKB.toLocaleString("pt-BR")} KB` : ""}`}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col rounded-lg border border-slate-800 bg-slate-900 p-6">
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-100">{title}</h3>
          <p className="text-xs text-slate-400">{description}</p>
        </div>
        {compactWhenFilled && editing && files.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setEditing(false)}
            className="h-7 px-2 text-slate-400 hover:bg-slate-800"
          >
            Fechar
          </Button>
        )}
      </div>

      <div
        onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
        onDragLeave={() => setDragActive(false)}
        onDrop={async (e) => {
          e.preventDefault();
          setDragActive(false);
          if (uploading) return;
          const files = allowDirectory
            ? await gatherFilesFromDataTransfer(e.dataTransfer)
            : Array.from(e.dataTransfer.files);
          handleUpload(files);
        }}
        onClick={() => {
          if (uploading) return;
          // Default do dropzone com pasta = abrir seletor de pasta direto
          if (allowDirectory) dirInputRef.current?.click();
          else inputRef.current?.click();
        }}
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
          Arraste e solte ou{" "}
          <span
            className="text-blue-400"
            onClick={(e) => {
              e.stopPropagation();
              if (uploading) return;
              if (allowDirectory) dirInputRef.current?.click();
              else inputRef.current?.click();
            }}
          >
            {allowDirectory ? "escolha uma pasta" : "clique para selecionar"}
          </span>
          {allowDirectory && (
            <>
              {" "}ou{" "}
              <span
                className="text-blue-400"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!uploading) inputRef.current?.click();
                }}
              >
                arquivos individuais
              </span>
            </>
          )}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {acceptedExtensions.join(", ")} · até {maxFileSizeMB}MB
          {allowDirectory && " · subpastas varridas, outros formatos ignorados"}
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
        {allowDirectory && (
          <input
            ref={dirInputRef}
            type="file"
            multiple
            // @ts-expect-error webkitdirectory eh atributo nao-padrao mas suportado em todos os browsers atuais
            webkitdirectory=""
            directory=""
            className="hidden"
            onChange={(e) => {
              if (e.target.files) handleUpload(Array.from(e.target.files));
              e.target.value = "";
            }}
          />
        )}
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
          <CollapsibleContent className="mt-2 space-y-2">
            <div className="flex justify-end">
              <Button
                variant="ghost"
                size="sm"
                disabled={uploading}
                onClick={handleClearAll}
                className="h-8 px-2 text-red-400 hover:bg-red-500/10 hover:text-red-300"
              >
                <Trash2 className="mr-1 h-4 w-4" /> Limpar todos
              </Button>
            </div>
            <div className="max-h-48 space-y-1 overflow-y-auto rounded-md border border-slate-800 bg-slate-950 p-2">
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
            </div>
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  );
}
