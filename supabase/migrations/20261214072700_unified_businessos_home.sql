CREATE FUNCTION public.studio_businessos_home(p_owner uuid, p_action jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE v_id uuid; v_business uuid; v_action text; v_instruction text;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_owner AND role='super_admin' AND lower(status::text)='active') THEN
  RETURN jsonb_build_object('status',403,'body',jsonb_build_object('error','Owner access required.'));
 END IF;
 IF p_action IS NULL THEN
  RETURN jsonb_build_object('status',200,'body',jsonb_build_object(
   'businesses',coalesce((SELECT jsonb_agg(to_jsonb(b)) FROM (SELECT id,slug,name,kind,objective,currency,monthly_target FROM businessos.businesses WHERE enabled ORDER BY name) b),'[]'::jsonb),
   'tasks',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM (SELECT t.id,t.instruction,t.status,t.result,t.error,t.attempts,t.created_at,t.updated_at,b.name AS business_name FROM businessos.tasks t LEFT JOIN businessos.businesses b ON b.id=t.business_id ORDER BY t.created_at DESC LIMIT 100) t),'[]'::jsonb),
   'counts',coalesce((SELECT jsonb_agg(to_jsonb(c)) FROM (SELECT status,count(*)::int AS total FROM businessos.tasks GROUP BY status) c),'[]'::jsonb),
   'worker',(SELECT jsonb_build_object('last_seen',last_seen,'state',state) FROM businessos.worker_state WHERE id='local')
  ));
 END IF;
 v_action:=p_action->>'action';
 IF v_action='updateBusiness' THEN
  IF length(trim(coalesce(p_action->>'objective',''))) NOT BETWEEN 1 AND 500 OR (p_action->>'monthlyTarget')::numeric<0 OR (p_action->>'monthlyTarget')::numeric>100000000 THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Invalid business objective or target.'));
  END IF;
  UPDATE businessos.businesses SET objective=trim(p_action->>'objective'),monthly_target=(p_action->>'monthlyTarget')::numeric WHERE id=(p_action->>'id')::uuid AND enabled RETURNING id INTO v_id;
  IF v_id IS NULL THEN RETURN jsonb_build_object('status',404,'body',jsonb_build_object('error','Business not found.')); END IF;
 ELSIF v_action='queue' THEN
  v_business:=(p_action->>'businessId')::uuid; v_instruction:=trim(coalesce(p_action->>'instruction',''));
  IF length(v_instruction) NOT BETWEEN 1 AND 8000 THEN RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Invalid task.')); END IF;
  IF v_business IS NOT NULL AND NOT EXISTS(SELECT 1 FROM businessos.businesses WHERE id=v_business AND enabled) THEN RETURN jsonb_build_object('status',404,'body',jsonb_build_object('error','Business not found.')); END IF;
  INSERT INTO businessos.tasks(business_id,created_by,instruction) VALUES(v_business,p_owner,v_instruction) RETURNING id INTO v_id;
  INSERT INTO businessos.task_events(task_id,event) VALUES(v_id,'queued');
  RETURN jsonb_build_object('status',201,'body',jsonb_build_object('ok',true,'id',v_id));
 ELSIF v_action IN ('cancel','retry') THEN
  IF v_action='cancel' THEN UPDATE businessos.tasks SET status='cancelled',updated_at=now() WHERE id=(p_action->>'id')::uuid AND status='queued' RETURNING id INTO v_id;
  ELSE UPDATE businessos.tasks SET status='queued',error=null,result=null,completed_at=null,lease_id=null,lease_until=null,updated_at=now() WHERE id=(p_action->>'id')::uuid AND status IN ('blocked','failed') AND attempts<3 RETURNING id INTO v_id; END IF;
  IF v_id IS NULL THEN RETURN jsonb_build_object('status',409,'body',jsonb_build_object('error','Action is not available for this task.')); END IF;
  INSERT INTO businessos.task_events(task_id,event) VALUES(v_id,v_action);
 ELSE RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Invalid request.'));
 END IF;
 RETURN jsonb_build_object('status',200,'body',jsonb_build_object('ok',true));
END; $$;
REVOKE ALL ON FUNCTION public.studio_businessos_home(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_home(uuid,jsonb) TO service_role;
