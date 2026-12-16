import type {Delivery} from './accounts';
import {email} from './validation';

type Settings = {JUDOQUIZ_RESEND_KEY?:string; JUDOQUIZ_EMAIL_FROM?:string};

// Only the API process holds the provider credentials. Tests inject a loopback transport.
export function recoveryDelivery(settings:Settings, send:typeof fetch=fetch):Delivery|undefined {
  const key=settings.JUDOQUIZ_RESEND_KEY?.trim();
  const from=settings.JUDOQUIZ_EMAIL_FROM?.trim();
  if(!key&&!from)return;
  if(!key||!from||/\s/.test(key))throw Error('Configuração de e-mail incompleta.');
  const sender=email(from);
  return async (address,code)=>{
    const response=await send('https://api.resend.com/emails',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({
        from:sender,to:[email(address)],subject:'Recupere seu acesso ao Judô Quiz',
        text:[
          'Recebemos um pedido para redefinir sua senha.',
          'Na tela Recuperar acesso, escolha Já tenho o código e cole o código abaixo.',
          code,
          'Ele vale por 30 minutos e pode ser usado uma única vez.',
          'Se você não fez este pedido, ignore a mensagem. Não compartilhe este código.'
        ].join('\n\n')
      })
    });
    if(!response.ok||typeof (await response.json())?.id!=='string')throw Error('Falha de entrega.');
  };
}
