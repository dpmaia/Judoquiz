import {Router,type Request} from 'express';
import {randomBytes} from 'node:crypto';
import type {Pool,PoolClient} from 'pg';
import {authenticate,reauthorize} from './accounts';
import {transaction} from './db';
import {catalog,finalize,openView,visible} from './attempts';
import {HttpError,object,uuid,username} from './validation';
import {indexQuestions,shuffle,shuffleOptions} from '../src/quiz';
import type {Question} from '../src/domain';
import {accountLimit,pageOffset,pageSize} from './limits';

export function requireAccess(ok:unknown):asserts ok {
  if(!ok)throw new HttpError(403,'Você não tem permissão para esta ação.');
}
export function check(ok:unknown,message='Confira os dados informados.'):asserts ok {
  if(!ok)throw new HttpError(400,message);
}
export function field(v:unknown,length=150){
  check(typeof v==='string'&&v.trim()&&v.length<=length);
  return v.trim();
}
export async function audit(db:PoolClient,actor:string,action:string,resource?:string,target?:string){
  await db.query('insert into jq_audit(actor,action,resource,target) values($1,$2,$3,$4)',[actor,action,resource,target]);
}
export async function closeOpen(db:PoolClient,c:string,user?:string,activity?:string){
  const {rows}=await db.query(`select t.id,t.account_id from judoquiz_attempts t join jq_activities a on a.id=t.activity_id
    where a.class_id=$1 and ($2::uuid is null or t.account_id=$2) and ($3::uuid is null or a.id=$3)
    and completed_at is null order by t.account_id`,[c,user,activity]);
  for(const r of rows)await finalize(db,r.account_id,r.id,undefined,true);
}
const code=()=>randomBytes(8).toString('hex');
const teacher=async(db:PoolClient,id:string,lock=false)=>!!(await db.query(`select 1 from jq_teacher t join judoquiz_accounts u on u.id=t.account_id where u.id=$1 and not suspended and status='approved'${lock?' for share of t,u':''}`,[id])).rowCount;
const classFields=(v:unknown)=>{
  const b=object(v,['name','description','belts','image']);
  const image=b.image?field(b.image,16000):'';
  check(!image||/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(image));
  return [field(b.name),b.description?field(b.description,1500):'',b.belts?field(b.belts,250):'',image];
};
const listing=`select c.*,u.username responsible,m.status,m.kind,m.rights,x.recipient,x.stay
 from jq_classes c join judoquiz_accounts u on u.id=c.owner
 left join jq_members m on m.class_id=c.id and m.account_id=$1
 left join jq_transfers x on x.class_id=c.id `;
async function listClasses(db:PoolClient,req:Request,id:string,offset:number){
  // Permissions and the rows they protect must come from the same snapshot.
  await db.query('set transaction isolation level repeatable read, read only');
  await reauthorize(db,req,id,{lock:'none'});
  const staff=await teacher(db,id);
  const result=await db.query(listing+'where c.owner=$1 or m.account_id=$1 or x.recipient=$1 order by c.name,c.id limit $2 offset $3',[id,pageSize+1,offset]);
  const rows=result.rows.slice(0,pageSize);
  for(const r of rows){
    const owner=r.owner===id;
    const active=r.status==='active';
    const can=(i:number)=>staff&&(owner||active&&r.kind==='assistant'&&r.rights[i]);
    r.mine=owner;
    r.transfer=r.recipient===id;
    r.staff=staff&&(owner||active&&r.kind==='assistant');
    if(!owner){delete r.recipient;delete r.stay;}
    if(!can(1))delete r.code;
    if(!r.staff)delete r.rights;
    if(!active&&!owner)continue;
    if(r.staff){
      r.people=(await db.query(`select m.account_id,m.status,m.kind,case when $5 then m.rights end rights,u.username from jq_members m join judoquiz_accounts u on u.id=m.account_id
        where class_id=$1 and (kind='assistant' or ($2 and status='active') or ($3 and status='requested') or ($4 and status='invited')) order by username`,[r.id,can(0),can(2),can(1),owner])).rows;
    }
    if(!r.staff && r.kind!=='student')continue;
    const activities=(await db.query(`select a.*,
      array(select account_id from jq_recipients where activity_id=a.id) recipients
      from jq_activities a where class_id=$1 order by name`,[r.id])).rows;
    r.activities=[];
    for(const a of activities){
      if(!r.staff&&(a.status==='draft'||!a.rules.all&&!a.recipients.includes(id)))continue;
      if(r.staff&&!can(4)&&!can(5)&&!can(6)&&!can(7))continue;
      if(!r.staff||!can(0))delete a.recipients;
      a.size=a.deck.length;
      if(can(4)||can(5))a.deck=visible(a.deck);
      else delete a.deck;
      if(!r.staff||can(6)||can(7)){
        a.results=(await db.query(`select t.id,u.username,completed_at,feedback,
          case when $3 then result->'correct' end correct, result->'seconds' seconds,
          case when $4 then result->'responses' end responses,
          case when $4 then t.deck end deck
          from judoquiz_attempts t join judoquiz_accounts u on u.id=t.account_id
          where activity_id=$1 and ($2::uuid is null or account_id=$2) and completed_at is not null order by completed_at`,
          [a.id,r.staff?null:id,!r.staff||can(6),can(7)])).rows;
      }
      r.activities.push(a);
    }
  }
  return {staff,classes:rows,nextOffset:result.rows.length>pageSize?offset+pageSize:null};
}

export function classroom(pool:Pool){
  const routes=Router();
  routes.use('/classes',authenticate(pool),accountLimit(60));
  routes.get('/classes',async(req,res)=>{
    const id=res.locals.account.id;
    res.json(await transaction(pool,db=>listClasses(db,req,id,pageOffset(req.query.offset))));
  });
  routes.post('/classes',async(req,res)=>{
    const id=res.locals.account.id;
    res.status(201).json(await transaction(pool,async db=>{
      await reauthorize(db,req,id);
      requireAccess(await teacher(db,id,true));
      const {rows:[c]}=await db.query('insert into jq_classes(owner,name,description,belts,image,code) values($1,$2,$3,$4,$5,$6) returning *',[id,...classFields(req.body),code()]);
      await audit(db,id,'Criou turma',c.id);
      return c;
    }));
  });
  routes.post('/classes/join',async(req,res)=>{
    const {code}=object(req.body,['code']);
    const id=res.locals.account.id;
    await transaction(pool,async db=>{
      const {rows:[c]}=await db.query('select * from jq_classes where code=$1 and not archived for update',[field(code)]);
      await reauthorize(db,req,id);
      check(c&&c.owner!==id,'Convite inválido ou revogado.');
      const r=await db.query(`insert into jq_members(class_id,account_id,kind,status) values($1,$2,'student','requested')
        on conflict(class_id,account_id) do update set status='requested',kind='student' where jq_members.status='denied'`,[c.id,id]);
      check(r.rowCount,'Confira seus vínculos e convites existentes.');
    });
    res.sendStatus(204);
  });
  routes.post('/classes/:id/:action',async(req,res)=>{
    const id:string=res.locals.account.id,c=req.params.id,action=req.params.action;
    check(uuid(c));
    const result=await transaction(pool,async db=>{
      // Lock first, then re-read membership so a just-revoked right cannot be reused.
      await db.query('select id from jq_classes where id=$1 for update',[c]);
      await reauthorize(db,req,id,{lock:'update'});
      const {rows:[r]}=await db.query(listing+'where c.id=$2',[id,c]);
      requireAccess(r);
      const owner=r.owner===id,active=r.status==='active',staff=await teacher(db,id,true);
      const can=(i:number)=>requireAccess(staff&&(owner||active&&r.kind==='assistant'&&r.rights[i]));
      const b=object(req.body??{},['user','rights','stay','activity','data','accept','attempt','feedback','groups']);
      const recipient=r.recipient===id;
      let target:string|undefined;
      if(r.archived&&!['restore','delete','transfer','decision','leave','remove'].includes(action))throw new HttpError(409,'Turma arquivada.');
      if(['invite','assistant','transfer','approve','deny','remove','rights'].includes(action)){
        if(action==='transfer'||action==='rights')requireAccess(owner&&staff);
        else if(action==='remove'&&!owner)can(3);
        else if(action==='invite')can(1);
        else if(action==='assistant')can(9);
        else if(action!=='remove')can(2);
        const {rows:[person]}=await db.query('select id from judoquiz_accounts where username=$1',[username(b.user)]);
        check(person&&person.id!==id&&person.id!==r.owner,'Destinatário inválido.');
        target=person.id;
      }
      switch(action){
        case 'edit':
          can(8);
          await db.query('update jq_classes set name=$2,description=$3,belts=$4,image=$5 where id=$1',[c,...classFields(b.data)]);
          break;
        case 'renew':case 'revoke':
          can(1);
          await db.query('update jq_classes set code=$2 where id=$1',[c,action==='renew'?code():null]);
          break;
        case 'invite':case 'assistant':{
          can(action==='invite'?1:9);
          if(action==='assistant')requireAccess(await teacher(db,target!,true));
          const change=await db.query(`insert into jq_members(class_id,account_id,kind,status) values($1,$2,$3,'invited')
            on conflict(class_id,account_id) do update set status='invited',kind=excluded.kind,rights=default where jq_members.status='denied'`,
            [c,target,action==='invite'?'student':'assistant']);
          check(change.rowCount,'Já existe um vínculo.');
          break;
        }
        case 'accept':case 'reject':
          requireAccess(r.status==='invited');
          if(action==='accept'&&r.kind==='assistant')requireAccess(staff);
          await db.query('update jq_members set status=$3 where class_id=$1 and account_id=$2',[c,id,action==='accept'?'active':'denied']);
          break;
        case 'approve':case 'deny':
          can(2);
          check((await db.query("update jq_members set status=$3 where class_id=$1 and account_id=$2 and status='requested'",[c,target,action==='approve'?'active':'denied'])).rowCount);
          break;
        case 'rights':
          requireAccess(owner&&staff);
          check(Array.isArray(b.rights)&&b.rights.length===10&&b.rights.every(v=>typeof v==='boolean'));
          check((await db.query("update jq_members set rights=$3 where class_id=$1 and account_id=$2 and kind='assistant' and status='active'",[c,target,b.rights])).rowCount);
          break;
        case 'leave':case 'remove':
          if(action==='leave'){requireAccess(active&&!owner);target=id}
          else if(!owner){can(3);requireAccess((await db.query("select 1 from jq_members where class_id=$1 and account_id=$2 and kind='student' and status='active'",[c,target])).rowCount)}
          else requireAccess(staff);
          await closeOpen(db,c,target);
          check((await db.query('delete from jq_members where class_id=$1 and account_id=$2',[c,target])).rowCount);
          break;
        case 'archive':case 'restore':case 'delete':
          requireAccess(owner&&staff);
          if(action==='delete'){
            await closeOpen(db,c);
            await db.query('delete from jq_classes where id=$1',[c]);
          }else await db.query('update jq_classes set archived=$2 where id=$1',[c,action==='archive']);
          break;
        case 'transfer':
          requireAccess(owner&&staff&&await teacher(db,target!,true));
          check(!(await db.query("select 1 from jq_members where class_id=$1 and account_id=$2 and kind='student' and status='active'",[c,target])).rowCount,'O destinatário é aluno desta turma.');
          await db.query('insert into jq_transfers values($1,$2,$3) on conflict(class_id) do update set recipient=$2,stay=$3',[c,target,b.stay===true]);
          break;
        case 'decision':
          requireAccess(recipient&&staff);
          check(typeof b.accept==='boolean');
          target=r.owner;
          if(b.accept){
            requireAccess(!(active&&r.kind==='student'));
            await db.query('delete from jq_members where class_id=$1 and account_id=$2',[c,id]);
            await db.query('update jq_classes set owner=$2 where id=$1',[c,id]);
            if(r.stay)await db.query("insert into jq_members(class_id,account_id,kind,status) values($1,$2,'assistant','active')",[c,r.owner]);
          }
          await db.query('delete from jq_transfers where class_id=$1',[c]);
          break;
        default:
          if(action==='draft'&&b.groups!==undefined){
            check(!b.activity&&Array.isArray(b.groups)&&b.groups.length<=20&&b.groups.every(v=>typeof v==='string'&&uuid(v)&&v!==c)&&new Set(b.groups).size===b.groups.length);
            const data=object(b.data,['name','rules','questions','students']);
            check(Array.isArray(data.students)&&!data.students.length,'Selecione turmas inteiras ou alunos de uma única turma.');
            for(const extra of b.groups){
              await db.query('select id from jq_classes where id=$1 for update',[extra]);
              const {rows:[other]}=await db.query(listing+'where c.id=$2',[id,extra]);
              requireAccess(other&&!other.archived&&staff&&(other.owner===id||other.status==='active'&&other.kind==='assistant'&&other.rights[4]));
              await activityAction(db,other,id,action,b,can);
            }
          }
          return activityAction(db,r,id,action,b,can);
      }
      await audit(db,id,action==='decision'?(b.accept?'Aceitou transferência':'Recusou transferência'):action,c,target);
    });
    if(result)res.json(result);else res.sendStatus(204);
  });
  return routes;
}

async function activityAction(db:PoolClient,c:Record<string,any>,id:string,action:string,b:Record<string,unknown>,can:(i:number)=>void){
  const {rows:[a]}=await db.query('select * from jq_activities where class_id=$1 and id=$2',[c.id,typeof b.activity==='string'&&uuid(b.activity)?b.activity:null]);
  if(action==='bank'){
    can(4);
    return visible((await catalog(db)).filter(q=>!q.scope).map(q=>shuffleOptions(q)));
  }
  if(action==='start')requireAccess(c.kind==='student'&&c.status==='active');
  else if(action==='feedback')can(6);
  else if(action==='draft'||action==='duplicate')can(4);
  else can(5);
  if(action!=='draft'||b.activity)check(a,'Atividade inexistente.');
  if(action==='start'){
    requireAccess(c.kind==='student'&&c.status==='active'&&a.status==='published');
    const rules=a.rules;
    requireAccess(rules.all||(await db.query('select 1 from jq_recipients where activity_id=$1 and account_id=$2',[a.id,id])).rowCount);
    const now=(await db.query('select clock_timestamp() as instant')).rows[0].instant.getTime();
    check(now>=Date.parse(rules.start)&&now<Date.parse(rules.end),'Fora do período da atividade.');
    const {rows}=await db.query('select * from judoquiz_attempts where activity_id=$1 and account_id=$2',[a.id,id]);
    const pending=rows.find(x=>!x.result);
    if(pending){
      if(pending.deadline.getTime()<=now) {await finalize(db,id,pending.id,undefined,true);return {expired:true}}
      return openView(pending);
    }
    check(rows.length<rules.limit,'Tentativas esgotadas.');
    const deck=(rules.random?shuffle<Question>(a.deck):a.deck).map((q:Question)=>rules.options?shuffleOptions(q):q);
    const config={...rules,program:'FMJ · art. 8º · V1',activity:a.name,group:c.name,classId:c.id,mode:'simulado',count:deck.length,gradeId:deck[0].introducedAt,categories:[],cumulative:false};
    const saved=await db.query('insert into judoquiz_attempts(account_id,config,deck,activity_id,deadline) values($1,$2,$3,$4,$5) returning *',
      [id,config,JSON.stringify(deck),a.id,new Date(Math.min(now+rules.minutes*60000,Date.parse(rules.end)))]);
    return openView(saved.rows[0]);
  }
  if(action==='feedback'){
    can(6);
    check(typeof b.attempt==='string'&&uuid(b.attempt));
    check((await db.query('update judoquiz_attempts set feedback=$1 where activity_id=$2 and id=$3 and completed_at is not null',[field(b.feedback,1000),a.id,b.attempt])).rowCount);
  }else if(action==='draft'||action==='duplicate'){
    can(4);
    if(action==='duplicate'){
      const {rows:[copy]}=await db.query("insert into jq_activities(class_id,name,rules,deck) select class_id,'Cópia de '||name,rules,deck from jq_activities where id=$1 returning id",[a.id]);
      await db.query('insert into jq_recipients select $1,account_id from jq_recipients where activity_id=$2',[copy.id,a.id]);
      await audit(db,id,action,copy.id);
      return copy;
    }
    check(!a||a.status==='draft');
    if(a&&!a.rules.all)can(0);
    const data=object(b.data,['name','rules','questions','students']);
    const name=field(data.name);
    const rules=object(data.rules,['start','end','minutes','limit','pass','review','grade','random','options','pause']);
    check(Date.parse(field(rules.end))>Date.parse(field(rules.start)),'Confira a disponibilidade e o prazo.');
    for(const [k,max] of Object.entries({minutes:1440,limit:100,pass:100})){
      const n=rules[k];check(typeof n==='number'&&Number.isInteger(n)&&n>=(k==='pass'?0:1)&&n<=max);
    }
    check(['now','close','never'].includes(field(rules.review))&&['best','last','first','average'].includes(field(rules.grade)));
    check(['random','options','pause'].every(k=>typeof rules[k]==='boolean'));
    const list=data.questions,students=data.students;
    check(Array.isArray(list)&&list.length>0&&list.length<=100&&new Set(list).size===list.length,'Escolha até 100 questões.');
    const bank=indexQuestions((await catalog(db)).filter(q=>!q.scope));
    const deck=list.map(key=>{
      const q=bank.get(key);
      return q&&shuffleOptions(q);
    });
    check(deck.every(Boolean));
    check(Array.isArray(students)&&students.every(v=>typeof v==='string'&&uuid(v)));
    if(students.length){
      can(0);
      check((await db.query("select 1 from jq_members where class_id=$1 and account_id=any($2::uuid[]) and kind='student' and status='active'",[c.id,students])).rowCount===students.length);
    }
    const params=[name,{...rules,all:students.length===0},JSON.stringify(deck),a?.id??c.id];
    const {rows:[saved]}=await db.query(a?'update jq_activities set name=$1,rules=$2,deck=$3 where id=$4 returning id':'insert into jq_activities(name,rules,deck,class_id) values($1,$2,$3,$4) returning id',params);
    await db.query('delete from jq_recipients where activity_id=$1',[saved.id]);
    await db.query('insert into jq_recipients select $1,unnest($2::uuid[])',[saved.id,students]);
    await audit(db,id,action,saved.id);
    return saved;
  }else{
    can(5);
    const next=action==='publish'&&a.status==='draft'?'published':action==='close'&&a.status==='published'?'closed':action==='file'&&a.status==='closed'?'archived':null;
    check(next,'Transição indisponível.');
    if(next==='published'){
      check(Date.parse(a.rules.end)>Date.now(),'Prazo vencido.');
      if(!a.rules.all){
        const {rows:[audience]}=await db.query(`select count(*)::int total,
          count(m.account_id)::int active from jq_recipients x
          left join jq_members m on m.account_id=x.account_id and m.class_id=$2
          and m.kind='student' and m.status='active' where x.activity_id=$1`,[a.id,c.id]);
        check(audience.total>0&&audience.total===audience.active,'Revise os destinatários. Há matrículas encerradas.');
      }
    }
    await db.query('update jq_activities set status=$1 where id=$2',[next,a.id]);
    if(next==='closed')await closeOpen(db,c.id,undefined,a.id);
  }
  await audit(db,id,action,a.id);
}
