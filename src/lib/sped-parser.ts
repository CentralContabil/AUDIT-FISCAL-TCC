/**
 * Extrai dados do registro 0000 do SPED EFD ICMS/IPI.
 * Layout (campos separados por |):
 *  1 REG  2 COD_VER  3 COD_FIN  4 DT_INI  5 DT_FIN  6 NOME
 *  7 CNPJ 8 CPF  9 UF  10 IE  11 COD_MUN  12 IM  13 SUFRAMA
 *  14 IND_PERFIL  15 IND_ATIV
 */
export interface Sped0000 {
  cnpj: string;
  razao_social: string;
  uf: string;
  periodo_ini: Date;
  periodo_fim: Date;
}

const parseDDMMYYYY = (s: string): Date | null => {
  if (!s || s.length !== 8) return null;
  const dd = Number(s.slice(0, 2));
  const mm = Number(s.slice(2, 4));
  const yyyy = Number(s.slice(4, 8));
  if (!dd || !mm || !yyyy) return null;
  const d = new Date(yyyy, mm - 1, dd);
  return Number.isNaN(d.getTime()) ? null : d;
};

export function parseSped0000(content: string): Sped0000 | null {
  const lines = content.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line.startsWith("|0000|")) continue;
    const parts = line.split("|");
    // ["", "0000", COD_VER, COD_FIN, DT_INI, DT_FIN, NOME, CNPJ, CPF, UF, ...]
    const dt_ini = parseDDMMYYYY(parts[4] ?? "");
    const dt_fim = parseDDMMYYYY(parts[5] ?? "");
    const nome = (parts[6] ?? "").trim();
    const cnpj = (parts[7] ?? "").replace(/\D+/g, "");
    const uf = (parts[9] ?? "").trim().toUpperCase();
    if (!dt_ini || !dt_fim || !nome || cnpj.length !== 14 || uf.length !== 2) {
      return null;
    }
    return { cnpj, razao_social: nome, uf, periodo_ini: dt_ini, periodo_fim: dt_fim };
  }
  return null;
}

/** Lê só o início do arquivo (suficiente para o registro 0000). */
export async function readSped0000FromFile(file: File): Promise<Sped0000 | null> {
  const head = file.slice(0, 64 * 1024);
  const text = await head.text();
  return parseSped0000(text);
}
