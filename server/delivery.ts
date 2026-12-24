import type {Delivery} from './accounts';
import {email} from './validation';
import type {Pool} from 'pg';

type Settings = {JUDOQUIZ_RESEND_KEY?:string; JUDOQUIZ_EMAIL_FROM?:string};

// Only the API process holds the provider credentials. Tests inject a loopback transport.
export function recoveryDelivery(settings:Settings, send:typeof fetch=fetch):Delivery|undefined {
  const key=settings.JUDOQUIZ_RESEND_KEY?.trim();
  const from=settings.JUDOQUIZ_EMAIL_FROM?.trim();
  if(!key&&!from)return;
  if(!key||!from||/\s/.test(key))throw Error('Configuração de e-mail incompleta.');
  const sender=email(from);
  return async (address,code,purpose='recover')=>{
    const verification=purpose==='verify';
    const response=await send('https://api.resend.com/emails',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({
        from:sender,to:[email(address)],subject:verification?'Confirme seu e-mail no Judô Quiz':'Recupere seu acesso ao Judô Quiz',
        text:[
          verification?'Recebemos um pedido para confirmar seu e-mail.':'Recebemos um pedido para redefinir sua senha.',
          verification?'Na sua conta, abra Segurança e cole o código abaixo.':'Na tela Recuperar acesso, escolha Já tenho o código e cole o código abaixo.',
          code,
          'Ele vale por 30 minutos e pode ser usado uma única vez.',
          'Se você não fez este pedido, ignore a mensagem. Não compartilhe este código.'
        ].join('\n\n')
      })
    });
    if(!response.ok||typeof (await response.json())?.id!=='string')throw Error('Falha de entrega.');
  };
}

export function budgetedDelivery(db:Pool, deliver:Delivery|undefined):Delivery|undefined {
  if(!deliver)return;
  return async (address,code,purpose)=>{
    const {rows:[reservation]}=await db.query<{allowed:boolean}>(
      'select public.jq_reserve_email_delivery() as allowed');
    if(!reservation?.allowed){
      console.warn('API: orçamento global de entrega de e-mail atingido.');
      throw Error('Limite de entrega de e-mail atingido.');
    }
    // Keep reservations after provider errors because delivery can be uncertain.
    await deliver(address,code,purpose);
  };
}
