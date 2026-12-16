// Native modal semantics keep focus inside the dialog and restore it on dismissal.
export function confirmAction(message:string,title='Confirmar ação?',label='Confirmar'){
  return new Promise<boolean>(resolve=>{
    const dialog=document.createElement('dialog');
    dialog.className='confirmation';
    dialog.setAttribute('aria-labelledby','confirmation-title');
    dialog.setAttribute('aria-describedby','confirmation-copy');
    const heading=document.createElement('h2');
    heading.id='confirmation-title';
    heading.textContent=title;
    const copy=document.createElement('p');
    copy.id='confirmation-copy';
    copy.textContent=message;
    const accept=document.createElement('button');
    accept.className='button';
    accept.textContent=label;
    accept.onclick=()=>dialog.close('ok');
    const cancel=document.createElement('button');
    cancel.className='button secondary';
    cancel.textContent='Cancelar';
    cancel.autofocus=true;
    cancel.onclick=()=>dialog.close();
    dialog.append(heading,copy,accept,cancel);
    dialog.onclose=()=>{
      dialog.remove();
      resolve(dialog.returnValue==='ok');
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}
