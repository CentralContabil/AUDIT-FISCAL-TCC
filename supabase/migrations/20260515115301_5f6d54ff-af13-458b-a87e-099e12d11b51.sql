CREATE OR REPLACE FUNCTION audit_fiscal.delete_job_cascade(_job_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'audit_fiscal', 'public'
AS $function$
BEGIN
  -- Allow long-running cascade for jobs with many XMLs
  PERFORM set_config('statement_timeout', '300000', true);

  DELETE FROM audit_fiscal.findings WHERE job_id = _job_id;
  -- xml_items / xml_eventos: no job_id index, delete via doc_id
  DELETE FROM audit_fiscal.xml_items
    WHERE doc_id IN (SELECT id FROM audit_fiscal.xml_docs WHERE job_id = _job_id);
  DELETE FROM audit_fiscal.xml_eventos
    WHERE doc_id IN (SELECT id FROM audit_fiscal.xml_docs WHERE job_id = _job_id);
  DELETE FROM audit_fiscal.xml_docs WHERE job_id = _job_id;
  DELETE FROM audit_fiscal.sped_c170 WHERE job_id = _job_id;
  DELETE FROM audit_fiscal.sped_c190 WHERE job_id = _job_id;
  DELETE FROM audit_fiscal.sped_c100 WHERE job_id = _job_id;
  DELETE FROM audit_fiscal.sped_d100 WHERE job_id = _job_id;
  DELETE FROM audit_fiscal.sped_e110 WHERE job_id = _job_id;
  DELETE FROM audit_fiscal.sped_e210 WHERE job_id = _job_id;
  DELETE FROM audit_fiscal.sped_itens WHERE job_id = _job_id;
  DELETE FROM audit_fiscal.sped_participantes WHERE job_id = _job_id;
  DELETE FROM audit_fiscal.sped_records WHERE job_id = _job_id;
  DELETE FROM audit_fiscal.files WHERE job_id = _job_id;
  DELETE FROM audit_fiscal.jobs WHERE id = _job_id;
END;
$function$;

-- Add missing job_id indexes to speed up future cascades / queries
CREATE INDEX IF NOT EXISTS ix_xml_eventos_job ON audit_fiscal.xml_eventos (job_id);
CREATE INDEX IF NOT EXISTS ix_xml_items_job ON audit_fiscal.xml_items (job_id);
CREATE INDEX IF NOT EXISTS ix_sped_e110_job ON audit_fiscal.sped_e110 (job_id);
CREATE INDEX IF NOT EXISTS ix_sped_e210_job ON audit_fiscal.sped_e210 (job_id);