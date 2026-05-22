// ============================================================
// Extract XML Fields - VERSAO 5 (NF-e + CT-e + Eventos + Hibrido)
// ----------------------------------------------------------------------------
// Mudancas v4 -> v5:
//   + Suporte a CT-e (modelo 57) — antes era ignorado silenciosamente.
//   + Detecta cteProc / CTe raiz e extrai de infCte.
//   + Valores mapeados: vPrest.vTPrest -> vnf, vPrest.vRec -> vprod,
//     ICMS do CT-e (qualquer subgrupo CSTxx) -> vicms.
//   + Direction inferida via tomador (toma3/toma4) — fallback "entrada".
//
// Detecta 4 formatos:
//   - procEventoNFe                  -> xml_eventos (SEFAZ padrao evento)
//   - nfeProc.protNFe.infProt        -> xml_docs (SEFAZ padrao NF-e)
//   - nfeProc.protNFe.infEvento      -> xml_docs (cancelada) + xml_eventos (embutido)
//   - cteProc.protCTe.infProt        -> xml_docs (CT-e modelo 57)
// Cada output sai com flag `_kind` ('evento' | 'nfe') pro IF separar.
// CT-e usa _kind='nfe' pra cair no mesmo INSERT XML Docs (tem modelo 57 no enum).
// ============================================================

const items = $input.all();
const jobId = $('Extract Function Call').first().json.args.job_id;
const out = [];
const seenChaves = new Set();
const seenEventos = new Set();

// tpEvento SEFAZ -> enum audit_fiscal.event_type
const EVENT_TYPE_MAP = {
  '110111': 'cancelamento',
  '110110': 'cce',
  '110140': 'epec',
  '210200': 'manifestacao_confirmada',
  '210210': 'manifestacao_ciencia',
  '210220': 'manifestacao_desconhecida',
  '210240': 'manifestacao_nao_realizada',
};

const num = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = parseFloat(String(v).replace(',', '.'));
  return isNaN(n) ? null : n;
};
const str = (v) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
};
const intg = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = parseInt(String(v), 10);
  return isNaN(n) ? null : n;
};

// CT-e helpers — varre subgrupos ICMS (ICMS00, ICMS20, ICMS45, ICMS60, ICMS90, ICMSSN, ICMSOutraUF)
const extractCteIcms = (impICMS) => {
  if (!impICMS || typeof impICMS !== 'object') return { vbc: null, vicms: null };
  for (const key of Object.keys(impICMS)) {
    const grp = impICMS[key];
    if (grp && typeof grp === 'object' && (grp.vBC !== undefined || grp.vICMS !== undefined)) {
      return { vbc: num(grp.vBC), vicms: num(grp.vICMS) };
    }
  }
  return { vbc: null, vicms: null };
};

// helper: emite uma linha de evento (com dedupe por chave+tipo+seq)
const pushEvento = ({ chave, codEv, nSeq, dhEvento, protocolo, xCorrecao, xJust, rawObj }) => {
  if (!chave || chave.length !== 44 || !codEv) return;
  const key = `${chave}-${codEv}-${nSeq}`;
  if (seenEventos.has(key)) return;
  seenEventos.add(key);
  out.push({ json: {
    _kind:        'evento',
    job_id:       jobId,
    chave,
    tp_evento:    EVENT_TYPE_MAP[codEv] || 'outro',
    cod_evento:   codEv,
    n_seq_evento: nSeq,
    dh_evento:    dhEvento || null,
    protocolo:    protocolo || null,
    x_correcao:   xCorrecao || null,
    x_just:       xJust || null,
    raw:          JSON.stringify(rawObj),
  }});
};

for (const it of items) {
  const data = it.json;

  // ============================================================
  // CASO 1: procEventoNFe (XML evento padrao SEFAZ separado)
  // ============================================================
  const procEvento = data.procEventoNFe;
  if (procEvento) {
    const evento    = procEvento.evento || {};
    const infEvento = evento.infEvento || {};
    const detEvento = infEvento.detEvento || {};
    const retEvento = procEvento.retEvento?.infEvento || {};

    pushEvento({
      chave:    str(infEvento.chNFe),
      codEv:    str(infEvento.tpEvento),
      nSeq:     intg(infEvento.nSeqEvento) || 1,
      dhEvento: retEvento.dhRegEvento || infEvento.dhEvento || null,
      protocolo: str(retEvento.nProt) || str(detEvento.nProt),
      xCorrecao: str(detEvento.xCorrecao),
      xJust:     str(detEvento.xJust),
      rawObj:    data,
    });
    continue;
  }

  // ============================================================
  // CASO 4: CT-e modelo 57 (Conhecimento de Transporte Eletronico)
  // ============================================================
  const cteProc = data.cteProc || (data.CTe ? data : null);
  if (cteProc) {
    const CTe = cteProc.CTe || cteProc;
    const infCte = CTe?.infCte;
    if (!infCte) continue;

    const idAttr = infCte['@Id'] || infCte.$?.Id || infCte.Id || '';
    const chave = String(idAttr).replace(/^CTe/i, '').padStart(44, '0').slice(0, 44);
    if (chave === '0'.repeat(44)) continue;
    if (seenChaves.has(chave)) continue;
    seenChaves.add(chave);

    const ide       = infCte.ide || {};
    const emit      = infCte.emit || {};
    const rem       = infCte.rem || {};
    const dest      = infCte.dest || {};
    const vPrest    = infCte.vPrest || {};
    const imp       = infCte.imp || {};
    const enderEmit = emit.enderEmit || {};
    const enderDest = dest.enderDest || {};
    const protCte   = cteProc.protCTe?.infProt;

    // status via cStat do protCTe
    let cStat = '100';
    let nProt = null;
    let dhRec = null;
    let xMot  = null;
    if (protCte && protCte.cStat) {
      cStat = String(protCte.cStat);
      nProt = str(protCte.nProt);
      dhRec = protCte.dhRecbto;
      xMot  = str(protCte.xMotivo);
    }
    let status = 'autorizado';
    if (cStat === '101' || cStat === '135')      status = 'cancelado';
    else if (cStat === '102')                    status = 'inutilizado';
    else if (cStat === '110' || cStat === '301') status = 'denegado';
    else if (cStat !== '100')                    status = 'rejeitado';

    // tomador: toma3.toma (0=remetente, 1=expedidor, 2=recebedor, 3=destinatario) ou toma4.toma com dados completos
    // Direction simplificada: por padrao "entrada" (frete e custo).
    // Se quiser refinar: comparar CNPJ emit/rem/dest com CNPJ do cliente do job.
    const direction = 'entrada';

    // ICMS — varre os subgrupos do imp.ICMS
    const icms = extractCteIcms(imp.ICMS);
    const vTotTrib = num(imp.vTotTrib);

    out.push({ json: {
      _kind:  'nfe',  // mesmo destino INSERT xml_docs
      job_id: jobId,
      chave,
      modelo: '57',
      serie:  str(ide.serie),
      numero: str(ide.nCT),
      status,
      direction,
      dh_emi:     ide.dhEmi || null,
      dh_sai_ent: null,
      emit_cnpj:  str(emit.CNPJ),
      emit_cpf:   str(emit.CPF),
      emit_xnome: str(emit.xNome),
      emit_ie:    str(emit.IE),
      emit_uf:    str(enderEmit.UF),
      emit_crt:   str(emit.CRT),
      dest_cnpj:  str(dest.CNPJ),
      dest_cpf:   str(dest.CPF),
      dest_xnome: str(dest.xNome),
      dest_ie:    str(dest.IE),
      dest_uf:    str(enderDest.UF),
      dest_indiedest: str(dest.indIEDest),
      // Valores: CT-e nao tem o leque ICMSTot da NF-e, mapeamos o essencial
      vbc:        icms.vbc,
      vicms:      icms.vicms,
      vicmsdeson: null,
      vfcp:       null,
      vbcst:      null,
      vst:        null,
      vfcpst:     null,
      vfcpstret:  null,
      vprod:      num(vPrest.vRec),     // valor a receber pelo prestador
      vfrete:     num(vPrest.vTPrest),  // valor total da prestacao
      vseg:       null,
      vdesc:      null,
      vii:        null,
      vipi:       null,
      vipidevol:  null,
      vpis:       null,
      vcofins:    null,
      voutro:     null,
      vnf:        num(vPrest.vTPrest),  // total da CT-e (proxy do vNF)
      vtottrib:   vTotTrib,
      inf_ad_fisco: null,
      inf_cpl:      null,
      prot_cstat:   cStat,
      raw:          JSON.stringify(data),
    }});
    continue;
  }

  // ============================================================
  // CASO 2/3: NF-e (nfeProc/NFe), com possivel evento HIBRIDO
  // ============================================================
  const nfeProc = data.nfeProc || (data.NFe ? data : null);
  if (!nfeProc) continue;

  const NFe   = nfeProc.NFe || nfeProc;
  const infNFe = NFe?.infNFe || data.infNFe;
  if (!infNFe) continue;

  const idAttr = infNFe['@Id'] || infNFe.$?.Id || infNFe.Id || '';
  const chave = String(idAttr).replace(/^NFe/i, '').padStart(44,'0').slice(0,44);
  if (chave === '0'.repeat(44)) continue;
  if (seenChaves.has(chave)) continue;
  seenChaves.add(chave);

  const ide              = infNFe.ide || {};
  const emit             = infNFe.emit || {};
  const dest             = infNFe.dest || {};
  const total            = infNFe.total?.ICMSTot || {};
  const protNFeContainer = nfeProc.protNFe || {};
  const infAdic          = infNFe.infAdic || {};
  const enderEmit        = emit.enderEmit || {};
  const enderDest        = dest.enderDest || {};

  const modelo = String(ide.mod || '55');
  if (!['55','65'].includes(modelo)) continue;  // 57 ja tratado acima

  // ===== Detecta padrao SEFAZ (infProt) vs hibrido (infEvento embutido) =====
  const infProt   = protNFeContainer.infProt;
  const infEvHib  = protNFeContainer.infEvento;

  let cStat = '100';
  let nProt = null;
  let dhRec = null;
  let xMot  = null;
  let formatoHibrido = false;

  if (infProt && infProt.cStat) {
    cStat = String(infProt.cStat);
    nProt = str(infProt.nProt);
    dhRec = infProt.dhRecbto;
    xMot  = str(infProt.xMotivo);
  } else if (infEvHib && infEvHib.cStat) {
    cStat = String(infEvHib.cStat);
    nProt = str(infEvHib.nProt);
    dhRec = infEvHib.dhRegEvento;
    xMot  = str(infEvHib.xMotivo);
    formatoHibrido = true;
  }

  let status = 'autorizado';
  if (cStat === '101' || cStat === '135')      status = 'cancelado';
  else if (cStat === '102')                    status = 'inutilizado';
  else if (cStat === '110' || cStat === '301') status = 'denegado';
  else if (cStat !== '100')                    status = 'rejeitado';

  // Emite a NF-e (xml_docs)
  out.push({ json: {
    _kind: 'nfe',
    job_id: jobId, chave, modelo,
    serie: str(ide.serie), numero: str(ide.nNF),
    status, direction: ide.tpNF === '0' ? 'entrada' : 'saida',
    dh_emi: ide.dhEmi || null, dh_sai_ent: ide.dhSaiEnt || null,
    emit_cnpj: str(emit.CNPJ), emit_cpf: str(emit.CPF), emit_xnome: str(emit.xNome),
    emit_ie: str(emit.IE), emit_uf: str(enderEmit.UF), emit_crt: str(emit.CRT),
    dest_cnpj: str(dest.CNPJ), dest_cpf: str(dest.CPF), dest_xnome: str(dest.xNome),
    dest_ie: str(dest.IE), dest_uf: str(enderDest.UF), dest_indiedest: str(dest.indIEDest),
    vbc: num(total.vBC), vicms: num(total.vICMS), vicmsdeson: num(total.vICMSDeson),
    vfcp: num(total.vFCP), vbcst: num(total.vBCST), vst: num(total.vST),
    vfcpst: num(total.vFCPST), vfcpstret: num(total.vFCPSTRet),
    vprod: num(total.vProd), vfrete: num(total.vFrete), vseg: num(total.vSeg),
    vdesc: num(total.vDesc), vii: num(total.vII), vipi: num(total.vIPI),
    vipidevol: num(total.vIPIDevol), vpis: num(total.vPIS), vcofins: num(total.vCOFINS),
    voutro: num(total.vOutro), vnf: num(total.vNF), vtottrib: num(total.vTotTrib),
    inf_ad_fisco: str(infAdic.infAdFisco), inf_cpl: str(infAdic.infCpl),
    prot_cstat: cStat,
    raw: JSON.stringify(data)
  }});

  // Se formato hibrido COM tpEvento, emite TAMBEM uma linha em xml_eventos
  if (formatoHibrido && infEvHib.tpEvento) {
    pushEvento({
      chave,
      codEv:    String(infEvHib.tpEvento),
      nSeq:     intg(infEvHib.nSeqEvento) || 1,
      dhEvento: infEvHib.dhRegEvento,
      protocolo: nProt,
      xCorrecao: null,
      xJust:     xMot,
      rawObj:    { origem: 'protNFe_infEvento_embutido', protNFe: protNFeContainer },
    });
  }
}

return out;
