
CREATE OR REPLACE FUNCTION audit_fiscal.delete_job_cascade(_job_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = audit_fiscal, public
AS $$
BEGIN
  DELETE FROM audit_fiscal.findings WHERE job_id = _job_id;
  DELETE FROM audit_fiscal.xml_items WHERE job_id = _job_id;
  DELETE FROM audit_fiscal.xml_eventos WHERE job_id = _job_id;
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
$$;

GRANT EXECUTE ON FUNCTION audit_fiscal.delete_job_cascade(uuid) TO authenticated;
