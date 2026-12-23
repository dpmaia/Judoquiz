import {Router} from 'express';
import type {Pool} from 'pg';
import {transaction} from './db';
import {authenticate,reauthorize} from './accounts';
import {audit,check,field,requireAccess} from './classes';
import {catalog,reviewLockedSQL} from './attempts';
import {questions,media,techniques} from '../src/content';
import {object,uuid} from './validation';
import {editOfficial} from './editorial';
import {accountLimit,pageOffset,pageSize} from './limits';

export function administration(pool:Pool){
  const routes=Router();
  const auth=authenticate(pool);
  const limited=accountLimit(60);
  routes.get('/profile',auth,limited,async(_,res)=>{
    const id=res.locals.account.id;
    const {rows:[profile]}=await pool.query(`select physical,photo,t.status from judoquiz_accounts u left join jq_teacher t on t.account_id=u.id where u.id=$1`,[id]);
    const {rows:owned}=await pool.query('select name,id,archived from jq_classes where owner=$1',[id]);
    const {rows:marks}=await pool.query(`select attempt_id,question_id,q.item->>'prompt' prompt,coalesce(q.item->>'version','1') version from jq_marks m join judoquiz_attempts t on t.id=m.attempt_id
      left join jq_activities a on a.id=t.activity_id cross join lateral jsonb_array_elements(t.deck) q(item)
      where favorite and t.account_id=$1 and q.item->>'id'=question_id and completed_at is not null and not (${reviewLockedSQL})`,[id]);
    res.json({...profile,owned,marks});
  });
  routes.post('/profile',auth,limited,async(req,res)=>{
    const {physical,photo}=object(req.body,['physical','photo']);
    check(typeof photo==='string'&&photo.length<=18000&&(!photo||/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(photo)));
    await transaction(pool,async db=>{
      await reauthorize(db,req,res.locals.account.id,{lock:'update'});
      await db.query('update judoquiz_accounts set physical=$1,photo=$2 where id=$3',[physical?field(physical):'',photo,res.locals.account.id]);
    });
    res.sendStatus(204);
  });
  routes.post('/marks',auth,limited,async(req,res)=>{
    const {id,question,favorite,report}=object(req.body,['id','question','favorite','report']);
    check(typeof id==='string'&&uuid(id));
    await transaction(pool,async db=>{
      await reauthorize(db,req,res.locals.account.id);
      const {rowCount}=await db.query(`insert into jq_marks(attempt_id,question_id,favorite,report)
      select t.id,$2,coalesce($3,false),coalesce($4,'') from judoquiz_attempts t left join jq_activities a on a.id=t.activity_id
      where t.id=$1 and t.account_id=$5 and t.deck @> $6::jsonb and t.completed_at is not null and not (${reviewLockedSQL})
      on conflict(attempt_id,question_id) do update set favorite=coalesce($3,jq_marks.favorite),report=coalesce($4,jq_marks.report),decision=case when $4 is null then jq_marks.decision end,note=case when $4 is null then jq_marks.note end`,
      [id,field(question),typeof favorite==='boolean'?favorite:null,report?field(report,1000):null,res.locals.account.id,JSON.stringify([{id:question}])]);
      requireAccess(rowCount);
    });
    res.sendStatus(204);
  });
  routes.post('/teacher',auth,limited,async(req,res)=>{
    const details=object(req.body,['name','academy','grade','reason']);
    for(const key of ['name','academy','grade','reason'])field(details[key],1000);
    check(field(details.name).includes(' '),'Informe o nome completo.');
    await transaction(pool,async db=>{
      const id=res.locals.account.id;
      await reauthorize(db,req,id);
      check((await db.query(`insert into jq_teacher(account_id,details) values($1,$2) on conflict(account_id)
        do update set details=$2,status='pending' where jq_teacher.status='denied'`,[id,details])).rowCount);
      await audit(db,id,'Solicitou acesso docente');
    });
    res.sendStatus(204);
  });
  routes.use('/manage',auth,limited,(_,res,next)=>{requireAccess(res.locals.account.role==='admin');next()});
  routes.get('/manage',async(req,res)=>{
    res.json(await transaction(pool,async db=>{
      await reauthorize(db,req,res.locals.account.id,{admin:true});
      const offset=pageOffset(req.query.offset);
      const {rows:users}=await db.query(`select u.id,username,email,suspended,role,t.status,t.details from judoquiz_accounts u left join jq_teacher t on u.id=t.account_id order by username,u.id limit $1 offset $2`,[pageSize+1,offset]);
      const {rows:reports}=await db.query(`select m.report_id,m.question_id,m.report,m.decision,m.note,
        q.item->>'prompt' prompt,q.item->>'answer' answer,coalesce(q.item->>'version','1') version
        from jq_marks m join judoquiz_attempts t on t.id=m.attempt_id
        cross join lateral jsonb_array_elements(t.deck) q(item)
        where m.report<>'' and q.item->>'id'=m.question_id order by m.report_id limit $1 offset $2`,[pageSize+1,offset]);
      const page={users:users.slice(0,pageSize),reports:reports.slice(0,pageSize),nextOffset:users.length>pageSize||reports.length>pageSize?offset+pageSize:null};
      if(offset)return page;
      return {
      metrics:(await db.query('select (select count(*) from jq_classes) classes,(select count(*) from judoquiz_attempts where completed_at is not null) attempts')).rows[0],
      ...page,
      events:(await db.query('select a.*,u.username,t.username as affected from jq_audit a left join judoquiz_accounts u on u.id=actor left join judoquiz_accounts t on t.id=target order by at desc limit 100')).rows,
      drafts:(await db.query('select question from jq_editorial order by updated_at desc')).rows.map(r=>r.question),
      bank:await catalog(db),
      sources:questions.filter(q=>q.mediaId||q.imagePath).map(q=>({...q,
        clip:media.find(m=>m.id===q.mediaId),title:techniques.find(t=>t.id===q.techniqueId)?.name??q.answer})),
      archived:(await db.query('select question from jq_bank where archived')).rows.map(r=>r.question)
      };
    }));
  });
  routes.post('/manage',async(req,res)=>{
    const {action,id,data}=object(req.body,['action','id','data']);
    const actor=res.locals.account.id;
    await transaction(pool,async db=>{
      // Share the advisory lock used by jq_admin_access before taking actor locks.
      await db.query('select pg_advisory_xact_lock(604172, 2)');
      await reauthorize(db,req,actor,{admin:true});
      if(action==='bank'||action==='saveDraft'){
        await editOfficial(db,actor,id,data,action==='bank');
        return;
      }
      if(action==='report'){
        check(typeof id==='string'&&uuid(id));
        const {decision,note}=object(data,['decision','note']);
        check(decision==='review'||decision==='keep');
        check((await db.query("update jq_marks set decision=$1,note=$2 where report_id=$3 and report<>''",[decision,field(note,1000),id])).rowCount);
        await audit(db,actor,decision==='review'?'Encaminhou relato':'Manteve versão',id);
        return;
      }
      check(typeof id==='string'&&uuid(id)&&id!==actor);
      if(action==='admin'){
        const {enabled,reason}=object(data,['enabled','reason']);
        check(typeof enabled==='boolean');
        await db.query('select public.jq_admin_access($1,$2,$3,$4)',[actor,id,enabled,field(reason,500)]);
        return;
      }
      if(action==='suspend'||action==='restore'){
        check((await db.query("update judoquiz_accounts set suspended=$1 where id=$2 and role<>'admin'",[action==='suspend',id])).rowCount);
        if(action==='suspend'){
          await db.query('delete from judoquiz_sessions where account_id=$1',[id]);
          await db.query('delete from jq_reset where account_id=$1',[id]);
          await db.query('delete from jq_email_verify where account_id=$1',[id]);
        }
      }else{
        check(action==='approved'||action==='denied');
        check((await db.query("update jq_teacher set status=$1 where account_id=$2 and (status='pending' or (status='approved' and $1='denied'))",[action,id])).rowCount);
      }
      await audit(db,actor,action,undefined,id);
    });
    res.sendStatus(204);
  });
  return routes;
}
