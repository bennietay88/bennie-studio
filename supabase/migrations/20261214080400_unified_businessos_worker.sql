CREATE FUNCTION public.studio_businessos_worker(p_action jsonb,p_paused boolean DEFAULT true) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE a text:=p_action->>'action'; v_task businessos.tasks%ROWTYPE; stale_id uuid; v_lease uuid; v_businesses jsonb; v_today timestamptz:=date_trunc('day',now() at time zone 'Asia/Kuala_Lumpur') at time zone 'Asia/Kuala_Lumpur'; v_status text; v_output text;
BEGIN
 IF a NOT IN ('claim','finish') THEN RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Invalid worker action.')); END IF;
 PERFORM pg_advisory_xact_lock(1820261214);
 FOR stale_id IN UPDATE businessos.tasks SET status='blocked',error='Worker lease expired; review before retry.',lease_id=NULL,lease_until=NULL,updated_at=now() WHERE status='running' AND lease_until<=now() RETURNING id LOOP
  INSERT INTO businessos.task_events(task_id,event) VALUES(stale_id,'lease_expired');
 END LOOP;
 IF a='claim' THEN
  IF p_paused OR (SELECT count(*) FROM businessos.task_events WHERE event='claimed' AND created_at>=v_today)>=20 THEN RETURN jsonb_build_object('status',200,'body',jsonb_build_object('task',NULL,'paused',true)); END IF;
  IF EXISTS(SELECT 1 FROM businessos.tasks WHERE status='running') THEN RETURN jsonb_build_object('status',200,'body',jsonb_build_object('task',NULL,'busy',true)); END IF;
  v_lease:=gen_random_uuid();
  UPDATE businessos.tasks SET status='running',attempts=attempts+1,lease_id=v_lease,lease_until=now()+interval '15 minutes',updated_at=now() WHERE id=(SELECT id FROM businessos.tasks WHERE status='queued' AND attempts<3 ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING * INTO v_task;
  INSERT INTO businessos.worker_state(id,last_seen,state) VALUES('local',now(),CASE WHEN v_task.id IS NULL THEN 'idle' ELSE 'running' END) ON CONFLICT(id) DO UPDATE SET last_seen=excluded.last_seen,state=excluded.state;
  IF v_task.id IS NULL THEN RETURN jsonb_build_object('status',200,'body',jsonb_build_object('task',NULL)); END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(b)),'[]'::jsonb) INTO v_businesses FROM (SELECT name,kind,objective,currency,monthly_target FROM businessos.businesses WHERE enabled AND (v_task.business_id IS NULL OR id=v_task.business_id) ORDER BY name) b;
  INSERT INTO businessos.task_events(task_id,event) VALUES(v_task.id,'claimed');
  RETURN jsonb_build_object('status',200,'body',jsonb_build_object('task',jsonb_build_object('id',v_task.id,'leaseId',v_lease,'instruction',v_task.instruction,'businesses',v_businesses)));
 END IF;
 v_status:=p_action->>'status'; v_output:=p_action->>'output';
 IF v_status NOT IN ('completed','blocked','failed') OR v_output IS NULL OR length(v_output)>60000 THEN RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Invalid worker outcome.')); END IF;
 UPDATE businessos.tasks SET status=v_status,result=CASE WHEN v_status='completed' THEN v_output ELSE NULL END,error=CASE WHEN v_status='completed' THEN NULL ELSE v_output END,lease_id=NULL,lease_until=NULL,updated_at=now(),completed_at=now() WHERE id=(p_action->>'id')::uuid AND status='running' AND lease_id=(p_action->>'leaseId')::uuid AND lease_until>now() RETURNING * INTO v_task;
 IF v_task.id IS NULL THEN RETURN jsonb_build_object('status',409,'body',jsonb_build_object('error','Task lease invalid or expired.')); END IF;
 INSERT INTO businessos.task_events(task_id,event) VALUES(v_task.id,v_status);
 UPDATE businessos.worker_state SET last_seen=now(),state=CASE WHEN v_status='blocked' THEN 'blocked' ELSE 'idle' END WHERE id='local';
 RETURN jsonb_build_object('status',200,'body',jsonb_build_object('ok',true));
END; $$;
REVOKE ALL ON FUNCTION public.studio_businessos_worker(jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_worker(jsonb,boolean) TO service_role;