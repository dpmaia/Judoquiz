import {Router} from 'express';
import type {Pool} from 'pg';
import {transaction} from './db';
import {authenticate} from './accounts';
import {audit,check,field,requireAccess} from './classes';
import {catalog} from './attempts';
import {questions,media,techniques} from '../src/content';
import {object,uuid} from './validation';
import {editOfficial} from './editorial';

export function administration(pool:Pool){
  const routes=Router();
  const auth=authenticate(pool);
  routes.get('/profile',auth,async(_,res)=>{
    const id=res.locals.account.id;
    const {rows:[profile]}=await pool.query(`select physical,photo,t.status from judoquiz_accounts u left join jq_teacher t on t.account_id=u.id where u.id=$1`,[id]);
    const {rows:owned}=await pool.query('select name,id,archived from jq_classes where owner=$1',[id]);
    const {rows:marks}=await pool.query(`select attempt_id,question_id,q.item->>'prompt' prompt,coalesce(q.item->>'version','1') version from jq_marks m join judoquiz_attempts a on a.id=m.attempt_id cross join lateral jsonb_array_elements(a.deck) q(item) where favorite and a.account_id=$1 and q.item->>'id'=question_id and completed_at is not null`,[id]);
    res.json({...profile,owned,marks});
  });
  routes.post('/profile',auth,async(req,res)=>{
    const {physical,photo}=object(req.body,['physical','photo']);
    check(typeof photo==='string'&&photo.length<=18000&&(!photo||/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(photo)));
    await pool.query('update judoquiz_accounts set physical=$1,photo=$2 where id=$3',[physical?field(physical):'',photo,res.locals.account.id]);
    res.sendStatus(204);
  });
  routes.post('/marks',auth,async(req,res)=>{
    const {id,question,favorite,report}=object(req.body,['id','question','favorite','report']);
    check(typeof id==='string'&&uuid(id));
    const {rowCount}=await pool.query(`insert into jq_marks(attempt_id,question_id,favorite,report)
      select id,$2,coalesce($3,false),coalesce($4,'') from judoquiz_attempts where id=$1 and account_id=$5 and deck @> $6::jsonb
      on conflict(attempt_id,question_id) do update set favorite=coalesce($3,jq_marks.favorite),report=coalesce($4,jq_marks.report),decision=case when $4 is null then jq_marks.decision end,note=case when $4 is null then jq_marks.note end`,
      [id,field(question),typeof favorite==='boolean'?favorite:null,report?field(report,1000):null,res.locals.account.id,JSON.stringify([{id:question}])]);
    requireAccess(rowCount);
    res.sendStatus(204);
  });
  routes.post('/teacher',auth,async(req,res)=>{
    const details=object(req.body,['name','academy','grade','reason']);
    for(const key of ['name','academy','grade','reason'])field(details[key],1000);
    check(field(details.name).includes(' '),'Informe o nome completo.');
    await transaction(pool,async db=>{
      const id=res.locals.account.id;
      check((await db.query(`insert into jq_teacher(account_id,details) values($1,$2) on conflict(account_id)
        do update set details=$2,status='pending' where jq_teacher.status='denied'`,[id,details])).rowCount);
      await audit(db,id,'Solicitou acesso docente');
    });
    res.sendStatus(204);
  });
  routes.use('/manage',auth,(_,res,next)=>{requireAccess(res.locals.account.role==='admin');next()});
  routes.get('/manage',async(_,res)=>{
    res.json(await transaction(pool,async db=>({
      metrics:(await db.query('select (select count(*) from jq_classes) classes,(select count(*) from judoquiz_attempts where completed_at is not null) attempts')).rows[0],
      users:(await db.query(`select u.id,username,email,suspended,role,t.status,t.details from judoquiz_accounts u left join jq_teacher t on u.id=t.account_id order by username`)).rows,
      events:(await db.query('select a.*,u.username,t.username as affected from jq_audit a left join judoquiz_accounts u on u.id=actor left join judoquiz_accounts t on t.id=target order by at desc limit 100')).rows,
      reports:(await db.query(`select m.report_id,m.question_id,m.report,m.decision,m.note,
        q.item->>'prompt' prompt,q.item->>'answer' answer,coalesce(q.item->>'version','1') version
        from jq_marks m join judoquiz_attempts t on t.id=m.attempt_id
        cross join lateral jsonb_array_elements(t.deck) q(item)
        where m.report<>'' and q.item->>'id'=m.question_id`)).rows,
      drafts:(await db.query('select question from jq_editorial order by updated_at desc')).rows.map(r=>r.question),
      bank:await catalog(db),
      sources:questions.filter(q=>q.mediaId||q.imagePath).map(q=>({...q,
        clip:media.find(m=>m.id===q.mediaId),title:techniques.find(t=>t.id===q.techniqueId)?.name??q.answer})),
      archived:(await db.query('select question from jq_bank where archived')).rows.map(r=>r.question)
    })));
  });
  routes.post('/manage',async(req,res)=>{
    const {action,id,data}=object(req.body,['action','id','data']);
    const actor=res.locals.account.id;
    await transaction(pool,async db=>{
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
        if(action==='suspend')await db.query('delete from judoquiz_sessions where account_id=$1',[id]);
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
