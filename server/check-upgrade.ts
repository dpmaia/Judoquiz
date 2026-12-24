import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {localSettings,connectionUrl} from './local-env';
import {connect} from './db';

const cfg=localSettings(true);
const pool=connect(connectionUrl(cfg,cfg.settings.POSTGRES_ADMIN_USER??'postgres',cfg.settings.POSTGRES_ADMIN_PASSWORD));
const db=await pool.connect();
try{
  await db.query('begin');
  const {rows:[r]}=await db.query("select current_database() db,current_setting('neon.branch_id',true) branch");
  assert.equal(r.db,'judoquiz');
  assert.ok(!r.branch);
  for(const legacy of [false,true]){
    const schema='test_'+randomBytes(8).toString('hex');
    await db.query('create schema '+schema);
    const migrate=(file:string)=>db.query(readFileSync(new URL('./migrations/'+file,import.meta.url),'utf8').replaceAll('public.',schema+'.'));
    await migrate('001_accounts_and_attempts.sql');
    if(legacy)await db.query(`
      insert into ${schema}.judoquiz_accounts(username,email,password_hash,score,grade_id) values('teste','teste@example.test','synthetic',1280,'amarela');
      insert into ${schema}.judoquiz_sessions select 'synthetic',id,now()+interval '1 hour' from ${schema}.judoquiz_accounts;
      insert into ${schema}.judoquiz_attempts(account_id,config,deck,result,completed_at) select id,'{}','[1]','{"score":1280}',now() from ${schema}.judoquiz_accounts`);
    await migrate('002_v1.sql');
    await migrate('003_administration.sql');
    await migrate('004_account_security.sql');
    await migrate('005_delivery_budget.sql');
    const reserve=async()=> (await db.query<{allowed:boolean}>(`select ${schema}.jq_reserve_email_delivery() as allowed`)).rows[0].allowed;
    const fillBudget=async(count:number,age:string)=>{
      await db.query(`delete from ${schema}.jq_email_deliveries`);
      await db.query(`insert into ${schema}.jq_email_deliveries(reserved_at)
        select clock_timestamp()-$1::interval from generate_series(1,$2)`,[age,count]);
    };
    // Use a future fixture for the one-second case so slow test runners do
    // not cross the threshold between insertion and reservation.
    await fillBudget(10,'-1 minute');
    assert.equal(await reserve(),false);
    await fillBudget(100,'2 hours');
    assert.equal(await reserve(),false);
    await fillBudget(3000,'2 days');
    assert.equal(await reserve(),false);
    await fillBudget(1,'32 days');
    assert.equal(await reserve(),true);
    assert.equal((await db.query(`select 1 from ${schema}.jq_email_deliveries`)).rowCount,1);
    if(!legacy)await db.query(`insert into ${schema}.judoquiz_accounts(username,email,password_hash) values('teste','teste@example.test','synthetic')`);
    assert.equal((await db.query(`select 1 from ${schema}.jq_profiles`)).rowCount,1);
    if(legacy){
      assert.equal((await db.query(`select 1 from ${schema}.judoquiz_accounts u
        join ${schema}.judoquiz_attempts t on t.account_id=u.id where score=1280 and grade_id='amarela' and result->>'score'='1280' and deck='[1]' and email_verified_at is null`)).rowCount,1);
      assert.equal((await db.query(`select 1 from ${schema}.judoquiz_sessions`)).rowCount,0);
    }
    console.log(legacy?'Atualização 001 com histórico verificada':'Instalação limpa verificada');
  }
}finally{
  await db.query('rollback');
  db.release();
  await pool.end();
}
