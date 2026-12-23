import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {spawnSync} from 'node:child_process';
import {test} from 'node:test';
import type {AddressInfo} from 'node:net';
import type {Account, Attempt, GradedResult, Question} from '../src/domain';
import {createApp} from './app';
import {connect} from './db';
import {testUrl,verifyTarget,verifyApplicationGrants,remote} from './target';
import {questions} from '../src/content';
import {expire} from './attempts';

test('contas, autorização e simulados no PostgreSQL', {timeout: remote ? 420_000 : 60_000}, async () => {
  const pool = connect(testUrl());
  await verifyTarget(pool);
  await verifyApplicationGrants(pool);
  console.log(remote?'Neon dev verificado':'PostgreSQL local verificado');
  let recovery='';
  const server = createApp(pool, 'http://localhost:5173',async(_,code)=>{recovery=code}).listen(0, '127.0.0.1');
  const suffix = randomBytes(8).toString('hex');
  const name = 'teste_' + suffix;
  const otherName = 'teste_admin_' + suffix;
  const email = name + '@example.test';
  const password = randomBytes(24).toString('hex');
  const created: string[] = [];
  try {
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api';
    async function request<T>(method: string, path: string, status: number, body?: unknown, token?: string): Promise<T> {
      const response = await fetch(base + path, {
        method,
        headers: {
          ...(body === undefined ? {} : {'Content-Type': 'application/json'}),
          ...(token ? {Authorization: 'Bearer ' + token} : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      assert.equal(response.status, status, method + ' ' + path);
      return status === 204 ? undefined as T : response.json();
    }
    const register = async (username: string, address: string) => {
      const account = await request<Account>('POST', '/accounts', 201, {username, email: address, password});
      created.push(account.id);
      return account;
    };
    const login = (username: string, secret = password) =>
      request<{account: Account; token: string}>('POST', '/sessions', 200, {username, password: secret});

    const visitorConfig={gradeId:'branca',mode:'treino',count:1,categories:['rei'],cumulative:true};
    const inventory=await request<{count:number}>('POST','/practice/availability',200,visitorConfig);
    const visitor=await request<Attempt>('POST','/practice',201,{...visitorConfig,available:inventory.count});
    const sample=visitor.questions[0];
    assert.equal(sample.answer,undefined);
    assert.equal(sample.explanation,undefined);
    assert.match(sample.imagePath!,/^\/api\/illustrations\/\d+$/);
    const reply=await request<any>('PATCH','/practice/'+visitor.id,200,{questionId:sample.id,selected:sample.options[0]});
    assert.equal(reply.correction.answer,questions.find(q=>q.id===sample.id)?.answer);
    await request('PATCH','/practice/'+visitor.id,409,{questionId:sample.id,selected:sample.options[1]});

    const profile = await register(' ' + name.toUpperCase() + ' ', ' ' + email.toUpperCase() + ' ');
    assert.deepEqual(profile, {id: profile.id, username: name, email, role: 'user', gradeId: 'branca', score: 0, photo: '',emailVerified:false,pendingEmail:null});
    await request('POST', '/accounts', 409, {username: name.toUpperCase(), email: 'other_' + email, password});
    await request('POST', '/accounts', 409, {username: otherName, email: email.toUpperCase(), password});
    await request('POST', '/accounts', 400, {username: otherName, email, password, role: 'admin'});
    await request('POST', '/sessions', 401, {username: name, password: 'invalid password'});
    await request('GET', '/me', 401);
    await request('GET', '/admin/accounts', 401);
    const {token} = await login(name.toUpperCase());
    assert.deepEqual(await request('GET', '/me', 200, undefined, token), profile);
    recovery='';
    await request('POST','/recover',204,{email});
    assert.equal(recovery,'','Endereço não confirmado não recebe código de recuperação.');
    await request('GET', '/admin/accounts', 403, undefined, token);
    await request('PATCH', '/me', 400, {score: 999, currentPassword: password}, token);
    await request('PATCH', '/me', 403, {email: 'updated_' + email, currentPassword: 'incorrect password'}, token);
    const edited = await request<Account>('PATCH', '/me', 200, {email: ' UPDATED_' + email, currentPassword: password}, token);
    assert.equal(edited.email,email);
    assert.equal(edited.pendingEmail,'updated_'+email);
    await request('POST','/email/verification',204,{},token);
    const confirmed=await request<Account>('POST','/email/confirm',200,{code:recovery},token);
    assert.equal(confirmed.email,'updated_'+email);
    assert.equal(confirmed.emailVerified,true);
    assert.equal(confirmed.pendingEmail,null);

    const start = (gradeId: string) => request<Attempt>('POST', '/attempts', 201,
      {gradeId, available:7,count: 10, categories: [], cumulative: true, mode: 'simulado'}, token);
    const finish = (attempt: Attempt, correct: number) => request<GradedResult>('POST', '/attempts/' + attempt.id + '/finish', 200, {
      answers: attempt.questions.map((question, index) => {
        assert.ok(!('answer' in (question as object)));
        const key=questions.find(q=>q.id===question.id)!.answer;
        return {questionId:question.id,selected:index<correct?key:question.options.find(option=>option!==key)};
      }),
    }, token);
    await request('POST','/attempts',400,{gradeId:'branca',count:10,mode:'simulado',categories:['rei'],cumulative:true},token);
    const floor = await finish(await start('branca'), 0);
    assert.equal(floor.score, 0);
    assert.equal(floor.scoreDelta, 0);
    const study = await finish(await start('cinza'), 10);
    assert.equal(study.correct, 10);
    assert.equal(study.scoreDelta, 0);
    const mixed = await finish(await start('branca'), 5);
    assert.deepEqual([mixed.correct,mixed.wrong,mixed.score],[5,2,20]);
    const round=await start('branca');
    const question=round.questions[0];
    const key=questions.find(q=>q.id===question.id)!.answer;
    const record=(selected:string,status=200)=>request<any>('PATCH','/attempts/'+round.id,status,{questionId:question.id,selected},token);
    assert.equal((await record(key)).correction.answer,key);
    await record(question.options.find(o=>o!==key)!,409);
    const [one,two]=await Promise.all([finish(round,10),finish(round,10)]);
    assert.deepEqual(one,two);
    assert.equal(one.score,90);
    const promotedRound=await finish(await start('branca'),10);
    assert.equal(promotedRound.gradeId,'branca-cinza');
    const demoted=await finish(await start('branca-cinza'),0);
    assert.equal(demoted.gradeId,'branca');
    const open=await start('branca');
    // Simulate a browser disappearing without posting a pause.
    await pool.query("update judoquiz_attempts set seen=now()-interval '10 minutes' where id=$1 and account_id=$2",[open.id,profile.id]);
    const interruption=await request<{deadline:string}>('PATCH','/attempts/'+open.id,200,{},token);
    const {rows:[protectedUntil]}=await pool.query("select deadline < now()+interval '23 hours 53 minutes' and deadline>now()+interval '23 hours 50 minutes' as kept from judoquiz_attempts where id=$1",[open.id]);
    assert.ok(protectedUntil.kept);
    const pause=()=>request<{deadline:string}>('PATCH','/attempts/'+open.id,200,{pause:true},token);
    assert.deepEqual(await pause(),interruption);
    assert.deepEqual(await pause(),interruption);
    await pool.query("update judoquiz_attempts set deadline=now()-interval '1 second' where id=$1 and account_id=$2",[open.id,profile.id]);
    const [expired]=await Promise.all([finish(open,10),expire(pool,profile.id)]);
    assert.equal(expired.correct,0);
    assert.deepEqual(await finish(open,10),expired);
    const abandoned=await start('branca');
    const saved=abandoned.questions[0];
    const correctOption=questions.find(q=>q.id===saved.id)!.answer;
    await request('PATCH','/attempts/'+abandoned.id,200,{questionId:saved.id,selected:correctOption},token);
    await pool.query("update judoquiz_attempts set seen=now()-interval '25 hours' where id=$1 and account_id=$2",[abandoned.id,profile.id]);
    await expire(pool,profile.id);
    const auto=await request<GradedResult>('GET','/attempts/'+abandoned.id,200,undefined,token);
    assert.ok(auto.expired);
    assert.equal(auto.correct,1);
    assert.equal(auto.wrong,6);
    assert.deepEqual(await finish(abandoned,7),auto);
    const practice=await request<Attempt>('POST','/attempts',201,{gradeId:'branca',count:1,mode:'treino',categories:[],cumulative:true},token);
    const practicePause=await request<any>('PATCH','/attempts/'+practice.id,200,{pause:true},token);
    assert.equal(practice.questions[0].answer,undefined);
    const practiced=practice.questions[0];
    const selection=practiced.options[0];
    const response=await request<any>('PATCH','/attempts/'+practice.id,200,{questionId:practiced.id,selected:selection},token);
    assert.equal(response.correction.answer,questions.find(q=>q.id===practiced.id)?.answer);
    assert.equal(practicePause.deadline,null);
    const practiceResult=await request<GradedResult>('POST','/attempts/'+practice.id+'/finish',200,
      {answers:[{questionId:practiced.id,selected:selection}]},token);
    assert.equal(practiceResult.scoreDelta,0);
    const history = await request<GradedResult[]>('GET', '/attempts', 200, undefined, token);
    assert.equal(history.length, 9);
    assert.deepEqual(await request('GET', '/attempts/' + study.id, 200, undefined, token), study);

    const admin = await register(otherName, otherName + '@example.test');
    let adminSession = await login(otherName);
    assert.deepEqual(await request('GET', '/attempts', 200, undefined, adminSession.token), []);
    await request('GET', '/attempts/' + study.id, 404, undefined, adminSession.token);
    const existingAdmin = await pool.query("select 1 from public.judoquiz_accounts where role = 'admin' limit 1");
    const promoted = spawnSync(process.execPath, ['--import', 'tsx', 'server/manage.ts', 'promote', otherName,...(remote?['--neon-dev']:[])], {encoding: 'utf8'});
    if (!existingAdmin.rowCount) {
      assert.equal(promoted.status, 0, 'comando de promoção');
      await request('GET','/me',401,undefined,adminSession.token);
      adminSession=await login(otherName);
      const list = await request<Account[]>('GET', '/admin/accounts', 200, undefined, adminSession.token);
      assert.equal(list.find(row => row.id === admin.id)?.role, 'admin');
    } else {
      assert.equal(promoted.status, 1, 'a promoção deve recusar um segundo administrador');
    }
    await assert.rejects(pool.query("update public.judoquiz_accounts set role = 'admin' where id = $1", [profile.id]), {code: '42501'});
    await assert.rejects(pool.query('update public.judoquiz_accounts set score = -1 where id = $1', [profile.id]), {code: '23514'});
    await assert.rejects(pool.query('create table public.jq_security_test_probe (id integer)'),{code:'42501'});
    await assert.rejects(pool.query("update public.jq_audit set action='test' where false"),{code:'42501'});
    await assert.rejects(pool.query('select public.jq_admin_access($1,$2,true,$3)',[profile.id,admin.id,'Ator inválido']),{code:'42501'});

    if(existingAdmin.rowCount){
      const {readFileSync}=await import('node:fs');
      const {connectionUrl,localSettings}=await import('./local-env');
      const {developmentUrl}=await import('./target');
      const owner=connect(remote?developmentUrl(true):connectionUrl(localSettings(),'judoquiz_migrator',readFileSync('.env.migrations','utf8').trim()));
      try{
        await verifyTarget(owner,true);
        await owner.query("update judoquiz_accounts set role='admin' where id=$1 and username=$2",[admin.id,otherName]);
        await owner.query('delete from judoquiz_sessions where account_id=$1',[admin.id]);
      }finally{await owner.end()}
      adminSession=await login(otherName);
    }
    const adminTTL=(await pool.query('select extract(epoch from (expires_at-now())) as seconds from judoquiz_sessions where account_id=$1',[admin.id])).rows[0].seconds;
    assert.ok(Number(adminTTL)>0&&Number(adminTTL)<=3600);
    const {rows:pageAccounts}=await pool.query(`insert into judoquiz_accounts(username,email,password_hash)
      select 'page_'||$1||'_'||n,'page_'||$1||'_'||n||'@example.test','synthetic' from generate_series(1,51) n returning id`,[suffix]);
    created.push(...pageAccounts.map(a=>a.id));
    const firstPage=await request<Account[]>('GET','/admin/accounts',200,undefined,adminSession.token);
    const secondPage=await request<Account[]>('GET','/admin/accounts?offset=50',200,undefined,adminSession.token);
    assert.equal(firstPage.length,50);assert.ok(secondPage.length>0);
    assert.equal(new Set([...firstPage,...secondPage].map(a=>a.id)).size,firstPage.length+secondPage.length);
    await pool.query('delete from judoquiz_accounts where id=any($1::uuid[])',[pageAccounts.map(a=>a.id)]);
    {
      const post=(who:string,path:string,body:unknown,status=204)=>request<any>('POST',path,status,body,who);
      const aux=await register('aux_'+suffix,'aux_'+email);
      const auxToken=(await login(aux.username)).token;
      const learner=await register('learner_'+suffix,'learner_'+email);
      const student=(await login(learner.username)).token;
      await post(student,'/email/verification',{});
      const verified=await post(student,'/email/confirm',{code:recovery},200);
      assert.equal(verified.emailVerified,true);
      for(const [who,user] of [[token,profile.id],[auxToken,aux.id]]){
        await post(who,'/teacher',{name:'Teste Local',academy:'Dojô',grade:'Roxa',reason:'Teste'});
        await post(who,'/classes',{name:'Grupo'},403);
        await post(adminSession.token,'/manage',{id:user,action:'approved'});
      }
      const group=await post(token,'/classes',{name:'A'},201);
      const path='/classes/'+group.id+'/';
      const secondGroup=await post(token,'/classes',{name:'B'},201);
      const otherPath='/classes/'+secondGroup.id+'/';
      for(const [who,user] of [[auxToken,aux.username],[student,learner.username]]){
        await post(who,'/classes/join',{code:secondGroup.code});
        await post(token,otherPath+'approve',{user});
      }
      await post(auxToken,otherPath+'edit',{data:{name:'X'}},403);
      await post(auxToken,otherPath+'bank',{},403);
      await post(auxToken,otherPath+'remove',{user:learner.username},403);
      await post(token,path+'revoke',{});
      await post(student,'/classes/join',{code:group.code},400);
      await post(token,path+'assistant',{user:aux.username});
      await post(auxToken,path+'accept',{});
      const grants=await request<any>('GET','/classes',200,undefined,auxToken);
      assert.deepEqual(grants.classes.find((c:any)=>c.id===group.id).rights,[true,true,true,false,true,true,true,false,false,false]);
      await post(auxToken,path+'archive',{},403);
      await post(auxToken,path+'rights',{user:name,rights:Array(10).fill(true)},403);
      await post(token,path+'invite',{user:learner.username});
      await post(student,path+'accept',{});
      await post(auxToken,path+'remove',{user:learner.username},403);
      const rules={start:new Date(Date.now()-60000),end:new Date(Date.now()+3600000),limit:2,minutes:30,pass:60,grade:'best',review:'close',options:true,random:true,pause:false};
      const draft=await post(auxToken,path+'draft',{data:{name:'Exame',rules,students:[],questions:[questions[0].id]}},200);
      const task={activity:draft.id};
      await post(token,path+'publish',task);
      let lastId='';
      for(let n=0;n<2;n++){
        const started=await post(student,path+'start',task,200);
        lastId=started.id;
        assert.equal(started.questions[0].answer,undefined);
        await post(student,'/marks',{id:lastId,question:questions[0].id,favorite:true},403);
        const result=await post(student,'/attempts/'+lastId+'/finish',{answers:[{questionId:questions[0].id,selected:questions[0].answer}]},200);
        assert.equal(result.locked,true);
        await post(student,'/marks',{id:lastId,question:questions[0].id,favorite:true},403);
        assert.equal(result.deck,undefined);
        assert.equal(result.scoreDelta,0);
      }
      await post(student,path+'start',task,400);
      const list=(who:string)=>request<any>('GET','/classes',200,undefined,who);
      const results=async()=> (await list(auxToken)).classes.find((g:any)=>g.id===group.id).activities.find((a:any)=>a.id===draft.id).results;
      assert.equal((await results())[0].responses,null);
      const lockedHistory=await request<any[]>('GET','/attempts',200,undefined,student);
      assert.ok(lockedHistory.every(row=>row.locked&&!row.deck&&!row.responses.length));
      const protectedAttempt=await request<any>('GET','/attempts/'+lastId,200,undefined,student);
      assert.ok(protectedAttempt.locked&&!protectedAttempt.deck&&!protectedAttempt.responses.length);
      await post(token,path+'rights',{user:aux.username,rights:Array(10).fill(false)});
      assert.equal((await list(auxToken)).classes.find((g:any)=>g.id===group.id).activities.length,0);
      for(const action of ['edit','revoke','draft','publish','feedback','assistant','approve','invite','remove','close','bank','transfer','delete']){
        await post(auxToken,path+action,{...task,user:learner.username},403);
      }
      await post(token,path+'rights',{user:aux.username,rights:Array(10).fill(true)});
      assert.equal((await results())[0].responses.length,1);
      const otherClass=(await list(auxToken)).classes.find((g:any)=>g.id===secondGroup.id);
      assert.equal(otherClass.people,undefined);
      assert.equal(otherClass.staff,false);
      await post(token,path+'close',task);
      const original=await request<any>('GET','/attempts/'+lastId,200,undefined,student);
      assert.equal(original.deck[0].answer,questions[0].answer);
      assert.equal(original.correct,1);
      await post(auxToken,'/marks',{id:lastId,question:questions[0].id,favorite:true},403);
      const neverDraft=await post(token,path+'draft',{data:{name:'Revisão não liberada',rules:{...rules,review:'never'},students:[],questions:[questions[0].id]}},200);
      const neverTask={activity:neverDraft.id};
      await post(token,path+'publish',neverTask);
      const neverAttempt=await post(student,path+'start',neverTask,200);
      const neverResult=await post(student,'/attempts/'+neverAttempt.id+'/finish',{answers:[{questionId:questions[0].id,selected:questions[0].answer}]},200);
      assert.equal(neverResult.locked,true);
      await post(token,path+'close',neverTask);
      await post(student,'/marks',{id:neverAttempt.id,question:questions[0].id,favorite:true},403);
      assert.equal((await request<any>('GET','/attempts/'+neverAttempt.id,200,undefined,student)).locked,true);
      // A correction is isolated from every other connection and always rolled back.
      const sandbox=await pool.connect();
      try{
        await sandbox.query('begin');
        const revised={...questions[0],prompt:'Versão sintética',answer:questions[0].options.find(v=>v!==questions[0].answer)};
        await sandbox.query('insert into jq_bank(id,question) values($1,$2) on conflict(id) do update set question=$2',[revised.id,revised]);
        const {catalog,finalize}=await import('./attempts');
        assert.equal((await catalog(sandbox)).find(q=>q.id===revised.id)?.prompt,revised.prompt);
        assert.deepEqual(await finalize(sandbox,learner.id,lastId),original);
        const {editOfficial}=await import('./editorial');
        const data={version:0,prompt:'Item temporário',options:['A','B','C','D'],answer:'A',reference:'Teste',explanation:'Teste',requirementId:'r1'};
        await editOfficial(sandbox,admin.id,null,data,false);
        const {rows:[draftRow]}=await sandbox.query('select id from jq_editorial where author=$1',[admin.id]);
        assert.ok(!(await catalog(sandbox)).some(q=>q.id===draftRow.id));
        await editOfficial(sandbox,admin.id,draftRow.id,data,true);
        assert.equal((await catalog(sandbox)).find(q=>q.id===draftRow.id)?.version,1);
        const video=questions.find(q=>q.mediaId&&!q.scope)!;
        const edit={...data,mediaSource:video.id,mediaApproved:true};
        await assert.rejects(editOfficial(sandbox,admin.id,null,edit,true),/autoria/);
        const authorized={...edit,author:'Teste',license:'Uso sintético'};
        await assert.rejects(editOfficial(sandbox,admin.id,null,{...authorized,start:-1},true),/início/);
        await editOfficial(sandbox,admin.id,null,authorized,true);
        assert.ok((await catalog(sandbox)).some(q=>q.author==='Teste'&&q.clip?.videoId));
      }finally{await sandbox.query('rollback');sandbox.release()}
      await post(token,path+'duplicate',task,200);
      // Two destinations receive independent drafts. Only the selected student
      // can open the second one, even if a teacher is enrolled there as a peer.
      const selection={name:'Duas turmas',rules,students:[],questions:[questions[0].id]};
      const shared=await post(token,path+'draft',{groups:[secondGroup.id],data:selection},200);
      const copy=(await list(token)).classes.find((g:any)=>g.id===secondGroup.id)
        .activities.find((a:any)=>a.name===selection.name);
      assert.notEqual(copy.id,shared.id);
      const individual={activity:copy.id};
      await post(token,otherPath+'draft',{...individual,data:{...selection,students:[learner.id]}},200);
      await post(token,otherPath+'publish',individual);
      await post(auxToken,otherPath+'start',individual,403);
      assert.equal((await list(auxToken)).classes.find((g:any)=>g.id===secondGroup.id).activities.length,0);
      const pending=await post(student,otherPath+'start',individual,200);
      await request('PATCH','/attempts/'+pending.id,403,{pause:true},student);
      await request('PATCH','/attempts/'+pending.id,200,{questionId:questions[0].id,selected:questions[0].answer},student);
      await post(token,otherPath+'remove',{user:learner.username});
      await post(student,otherPath+'start',individual,403);
      const removed=await request<any>('GET','/attempts/'+pending.id,200,undefined,student);
      assert.equal(removed.correct,1);
      assert.equal(removed.locked,true);
      assert.equal(removed.scoreDelta,0);
      assert.equal((await list(student)).classes.find((g:any)=>g.id===group.id).status,'active');
      await post(token,otherPath+'close',individual);
      await post(token,otherPath+'file',individual);
      await post(token,otherPath+'invite',{user:learner.username});
      await post(student,otherPath+'accept',{});
      await post(token,path+'publish',{activity:shared.id});
      await post(token,path+'archive',{});
      await post(token,path+'invite',{user:learner.username},409);
      await post(token,path+'restore',{});
      await post(student,path+'leave',{});
      await post(student,path+'start',{activity:shared.id},403);
      const afterLeaving=await request<any>('GET','/me',200,undefined,student);
      assert.equal(afterLeaving.gradeId,learner.gradeId);
      assert.equal(afterLeaving.score,learner.score);
      assert.equal((await results()).length,2);
      assert.equal((await list(student)).classes.find((g:any)=>g.id===secondGroup.id).status,'active');
      assert.deepEqual(await request('GET','/attempts/'+lastId,200,undefined,student),original);
      await post(token,path+'transfer',{user:aux.username,stay:true});
      await post(auxToken,path+'decision',{accept:false});
      await post(token,path+'transfer',{user:aux.username,stay:true});
      await post(auxToken,path+'decision',{accept:true});
      await post(token,path+'delete',{},403);
      await post(token,otherPath+'archive',{});
      await post(token,otherPath+'transfer',{user:admin.username},403);
      const pendingOwner=await register('pending_'+suffix,'pending_'+email);
      const pendingSession=await login(pendingOwner.username);
      await post(pendingSession.token,'/teacher',{name:'Pessoa Teste',academy:'Dojô',grade:'Marrom',reason:'Teste'});
      await post(adminSession.token,'/manage',{id:pendingOwner.id,action:'denied'});
      await post(pendingSession.token,'/classes',{name:'Não autorizada'},403);
      await request('GET','/me',200,undefined,pendingSession.token);
      await post(pendingSession.token,'/teacher',{name:'Pessoa Teste',academy:'Dojô',grade:'Marrom',reason:'Nova solicitação'});
      await post(adminSession.token,'/manage',{id:pendingOwner.id,action:'approved'});
      await post(token,otherPath+'transfer',{user:pendingOwner.username});
      await post(auxToken,path+'delete',{});
      assert.equal((await request<any>('GET','/attempts/'+lastId,200,undefined,student)).deck[0].answer,questions[0].answer);
      await post(student,'/marks',{id:lastId,question:questions[0].id,report:'Conferir enunciado '+suffix,favorite:true});
      const managed=await request<any>('GET','/manage',200,undefined,adminSession.token);
      assert.ok(managed.sources.some((q:Question)=>q.clip?.videoId));
      assert.ok(managed.users.every((u:any)=>!('score' in u)&&!('gradeId' in u)));
      const bookmarks=await request<any>('GET','/profile',200,undefined,student);
      assert.ok(bookmarks.marks.some((q:any)=>q.prompt===questions[0].prompt));
      const report=managed.reports.find((r:any)=>r.report==='Conferir enunciado '+suffix);
      assert.equal(report.prompt,questions[0].prompt);
      assert.ok(!report.account_id&&!report.attempt_id);
      await post(adminSession.token,'/manage',{action:'report',id:report.report_id,data:{decision:'keep',note:'Conferido'}});
      const adminChange={action:'admin',id:learner.id,data:{enabled:true,reason:'Teste de delegação'}};
      await post(student,'/manage',adminChange,403);
      await post(adminSession.token,'/manage',adminChange);
      await request('GET','/me',401,undefined,student);
      const delegated=await login(learner.username);
      const directory=await request<any[]>('GET','/admin/accounts',200,undefined,delegated.token);
      assert.ok(directory.every(u=>!('score' in u)&&!('gradeId' in u)));
      // Make revocation and an already authenticated write overlap at the same lock.
      const revoking=await pool.connect();
      let queued:Promise<unknown>|undefined;
      try{
        await revoking.query('begin');
        await revoking.query('select public.jq_admin_access($1,$2,false,$3)',[admin.id,learner.id,'Teste concorrente']);
        queued=post(delegated.token,'/manage',{action:'report',id:report.report_id,data:{decision:'review',note:'Ação revogada'}},401);
        void queued.catch(()=>{});
        let waiting=false;
        for(let i=0;i<100&&!waiting;i++){
          const {rows:[state]}=await pool.query(`select exists(select 1 from pg_stat_activity where pid<>pg_backend_pid()
            and wait_event_type='Lock' and query='select pg_advisory_xact_lock(604172, 2)') as waiting`);
          waiting=state.waiting;
          if(!waiting)await new Promise(resolve=>setTimeout(resolve,10));
        }
        assert.ok(waiting,'A transação protegida aguardou a revogação');
        await revoking.query('commit');
        await queued;
      }finally{
        await revoking.query('rollback');revoking.release();
        if(queued)await queued.catch(()=>{});
      }
      assert.equal((await pool.query('select note from jq_marks where report_id=$1',[report.report_id])).rows[0].note,'Conferido');
      await request('GET','/manage',401,undefined,delegated.token);
      recovery='';
      await post(student,'/recover',{email:learner.email});
      for(let i=0;i<20&&!recovery;i++)await new Promise(resolve=>setTimeout(resolve,10));
      const revokedCode=recovery;
      assert.ok(revokedCode);
      await post(adminSession.token,'/manage',{action:'suspend',id:learner.id});
      await post(student,'/reset',{code:revokedCode,password},400);
      await request('POST','/sessions',401,{username:learner.username,password});
      await post(adminSession.token,'/manage',{action:'restore',id:learner.id});
      recovery='';
      await post(student,'/recover',{email:learner.email});
      for(let i=0;i<20&&!recovery;i++)await new Promise(resolve=>setTimeout(resolve,10));
      assert.ok(recovery);
      await post(student,'/reset',{code:recovery,password});
      await post(student,'/reset',{code:recovery,password},400);
    }
    const second = await login(name);
    const nextPassword = randomBytes(24).toString('hex');
    await request('PATCH', '/me', 200, {password: nextPassword, currentPassword: password}, token);
    await request('GET', '/me', 401, undefined, second.token);
    await request('DELETE', '/sessions/current', 204, undefined, token);
    await request('GET', '/me', 401, undefined, token);
    const last = await login(name, nextPassword);
    await request('DELETE', '/me', 403, {currentPassword: password}, last.token);
    const impact=await request<any>('GET','/profile',200,undefined,last.token);
    assert.equal(impact.owned.length,1);
    await request('DELETE','/me',400,{currentPassword:nextPassword},last.token);
    await request('DELETE', '/me', 204, {currentPassword: nextPassword,owned:impact.owned.map((r:any)=>r.id)}, last.token);
    assert.equal((await pool.query('select 1 from jq_classes where owner=$1',[profile.id])).rowCount,0);
    await request('GET', '/me', 401, undefined, last.token);
    assert.equal((await pool.query('select 1 from public.judoquiz_attempts where account_id = $1', [profile.id])).rowCount, 0);
  } finally {
    server.close();
    try { await pool.query('delete from public.judoquiz_accounts where id = any($1::uuid[])', [created]); }
    finally { await pool.end(); }
  }
});
