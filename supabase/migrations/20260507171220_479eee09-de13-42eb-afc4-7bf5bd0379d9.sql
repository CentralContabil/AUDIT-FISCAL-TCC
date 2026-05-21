
-- 1) Recreate SECURITY DEFINER views with security_invoker=on
ALTER VIEW audit_fiscal.v_sped_sem_xml SET (security_invoker = on);
ALTER VIEW audit_fiscal.v_comparativo_chave SET (security_invoker = on);
ALTER VIEW audit_fiscal.v_cancelado_escriturado SET (security_invoker = on);
ALTER VIEW audit_fiscal.v_xml_sem_sped SET (security_invoker = on);
ALTER VIEW audit_fiscal.v_job_resumo SET (security_invoker = on);

-- 2) Set search_path on all fn_* functions
ALTER FUNCTION audit_fiscal.fn_clean_open_findings(uuid, text, text) SET search_path = audit_fiscal, public;
ALTER FUNCTION audit_fiscal.fn_generate_report_metrics(uuid, integer) SET search_path = audit_fiscal, public;
ALTER FUNCTION audit_fiscal.fn_recalculate_e110(uuid) SET search_path = audit_fiscal, public;
ALTER FUNCTION audit_fiscal.fn_recalculate_e210(uuid) SET search_path = audit_fiscal, public;
ALTER FUNCTION audit_fiscal.fn_run_all_validations(uuid) SET search_path = audit_fiscal, public;
ALTER FUNCTION audit_fiscal.fn_validate_9900_inconsistente(uuid) SET search_path = audit_fiscal, public;
ALTER FUNCTION audit_fiscal.fn_validate_cadastros(uuid) SET search_path = audit_fiscal, public;
ALTER FUNCTION audit_fiscal.fn_validate_cce_campo_critico(uuid) SET search_path = audit_fiscal, public;
ALTER FUNCTION audit_fiscal.fn_validate_ncm_cadastro(uuid) SET search_path = audit_fiscal, public;
ALTER FUNCTION audit_fiscal.fn_validate_xml_nao_escriturado(uuid) SET search_path = audit_fiscal, public;
ALTER FUNCTION audit_fiscal.fn_validate_aliquota_interestadual(uuid) SET search_path = audit_fiscal, public;
ALTER FUNCTION audit_fiscal.fn_validate_c190_vs_c100(uuid) SET search_path = audit_fiscal, public;
ALTER FUNCTION audit_fiscal.fn_validate_cancelado_escriturado(uuid) SET search_path = audit_fiscal, public;
ALTER FUNCTION audit_fiscal.fn_validate_cfop_xml_vs_sped(uuid) SET search_path = audit_fiscal, public;
ALTER FUNCTION audit_fiscal.fn_validate_cst_vs_crt(uuid) SET search_path = audit_fiscal, public;
ALTER FUNCTION audit_fiscal.fn_validate_icms_st_mva(uuid) SET search_path = audit_fiscal, public;
ALTER FUNCTION audit_fiscal.fn_validate_manifestacao_desconhecimento(uuid) SET search_path = audit_fiscal, public;
ALTER FUNCTION audit_fiscal.fn_validate_suspensao_diferimento(uuid) SET search_path = audit_fiscal, public;
ALTER FUNCTION audit_fiscal.fn_validate_vtottrib_zerado(uuid) SET search_path = audit_fiscal, public;
ALTER FUNCTION audit_fiscal.tg_set_updated_at() SET search_path = audit_fiscal, public;

-- 3) Revoke EXECUTE from anon/public on SECURITY DEFINER functions
REVOKE EXECUTE ON FUNCTION audit_fiscal.delete_job_cascade(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION audit_fiscal.fn_list_job_files(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION audit_fiscal.fn_cleanup_old_storage(integer) FROM PUBLIC, anon, authenticated;

-- 4) Add SELECT policies for authenticated on tables with RLS enabled but no policy
CREATE POLICY "authenticated_select_ref_ncm" ON audit_fiscal.ref_ncm FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_select_ref_cfop" ON audit_fiscal.ref_cfop FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_select_ref_aliq_interestadual" ON audit_fiscal.ref_aliq_interestadual FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_select_ref_aliq_interna" ON audit_fiscal.ref_aliq_interna FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_select_ref_mva_st" ON audit_fiscal.ref_mva_st FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_select_ref_cst" ON audit_fiscal.ref_cst FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_select_sped_participantes" ON audit_fiscal.sped_participantes FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_select_sped_itens" ON audit_fiscal.sped_itens FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_select_sped_e110" ON audit_fiscal.sped_e110 FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_select_sped_e210" ON audit_fiscal.sped_e210 FOR SELECT TO authenticated USING (true);

-- service_role full access on those tables
CREATE POLICY "service_role_all" ON audit_fiscal.ref_ncm FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_all" ON audit_fiscal.ref_cfop FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_all" ON audit_fiscal.ref_aliq_interestadual FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_all" ON audit_fiscal.ref_aliq_interna FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_all" ON audit_fiscal.ref_mva_st FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_all" ON audit_fiscal.ref_cst FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_all" ON audit_fiscal.sped_participantes FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_all" ON audit_fiscal.sped_itens FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_all" ON audit_fiscal.sped_e110 FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_all" ON audit_fiscal.sped_e210 FOR ALL TO service_role USING (true) WITH CHECK (true);
