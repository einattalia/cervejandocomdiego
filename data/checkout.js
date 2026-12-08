(()=>{
  'use strict';
  const $=s=>document.querySelector(s);
  const dialog=$('#checkoutDialog'),form=$('#checkoutForm'),close=$('#checkoutClose'),msg=$('#checkoutMessage'),pay=$('#checkoutPay'),age=$('#ageConfirmed');
  const fmt=v=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(v)||0);
  let shippingEnabled=false, pilotOnly=false, shippingConfigReady=false, shippingQuote=null, quoteRequest=0, paying=false;
  const cep=$('#customerCep'), city=$('#customerCity');
  const shippingFields=document.createElement('div');
  shippingFields.hidden=true;
  const quoteButton=document.createElement('button');
  quoteButton.type='button';
  quoteButton.textContent='Calcular entrega pelo CEP';
  const optionsLabel=document.createElement('label');
  optionsLabel.textContent='Opções de entrega';
  optionsLabel.hidden=true;
  const optionsSelect=document.createElement('select');
  optionsLabel.append(optionsSelect);
  const quoteStatus=document.createElement('p');
  quoteStatus.setAttribute('role','status');
  shippingFields.append(quoteButton,optionsLabel,quoteStatus);
  $('#addressFields')?.append(shippingFields);

  const deliverySelected=()=>form?.querySelector('input[name="deliveryType"]:checked')?.value==='delivery';
  const cartItems=()=>(window.CervejandoCart?.getItems?.()||[]).map(i=>({type:i.type||'beer',slug:i.slug,quantity:i.quantity}));
  const cartKey=()=>JSON.stringify(cartItems());
  function selectedQuote(){
    if(shippingQuote?.cep!==cep?.value||shippingQuote?.cart!==cartKey())return null;
    return shippingQuote.options.find(option=>option.id===optionsSelect.value)||null;
  }
  function clearQuote(){
    quoteRequest++;
    shippingQuote=null;
    quoteButton.disabled=false;
    optionsLabel.hidden=true;
    quoteStatus.textContent='';
    syncSummary();
    syncPayState();
  }

  quoteButton.addEventListener('click',async()=>{
    clearQuote();
    const request=quoteRequest;
    const destinationCep=cep.value;
    const items=cartItems(), cart=JSON.stringify(items);
    quoteButton.disabled=true;
    quoteStatus.textContent='Consultando opções de entrega…';
    try{
      const response=await fetch('/api/create-checkout-session',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'quote',items,delivery:{type:'delivery',address:{cep:destinationCep}}})
      });
      const data=await response.json();
      if(request!==quoteRequest)return;
      if(!response.ok)throw new Error(data.error||'Não foi possível calcular a entrega.');
      city.value=data.destination.city;
      shippingQuote={cep:destinationCep,cart,options:data.options,sandbox:data.sandbox};
      optionsSelect.replaceChildren(...data.options.map(option=>{
        const deadline=option.days?(' · '+option.days+' dia(s) útil(eis) de transporte'):'';
        return new Option(option.label+' · '+fmt(option.cents/100)+deadline,option.id);
      }));
      optionsLabel.hidden=!data.options.length;
      quoteStatus.textContent=!data.options.length?'Nenhum serviço disponível para este CEP.':
        data.sandbox?[(data.notice||'Cotação de teste. Pagamentos indisponíveis.'),data.package?('Caixa piloto: '+data.package.quantity+' lata(s), '+data.package.weight.toLocaleString('pt-BR')+' kg.'):''].filter(Boolean).join(' '):'';
    }catch(err){
      if(request===quoteRequest)quoteStatus.textContent=err.message||'Não foi possível calcular a entrega.';
    }finally{
      if(request===quoteRequest){quoteButton.disabled=false;syncSummary();syncPayState();}
    }
  });
  cep?.addEventListener('input',clearQuote);
  optionsSelect.addEventListener('change',()=>{syncSummary();syncPayState();});
  if(form)fetch('/api/create-checkout-session',{cache:'no-store'}).then(async response=>{
    if(!response.ok)throw new Error('Configuração indisponível');
    const config=await response.json();
    shippingEnabled=config.shippingEnabled===true;
    pilotOnly=config.pilotOnly===true;
    shippingConfigReady=true;
    window.cervejandoShippingEnabled=shippingEnabled;
    window.dispatchEvent(new Event('cervejando:shipping-config'));
    setDelivery(deliverySelected()?'delivery':'pickup');syncSummary();syncPayState();
  }).catch(()=>{if(deliverySelected())msg.textContent='Recarregue a página para consultar a entrega.';});

  function syncSummary(){const api=window.CervejandoCart;const items=api?.getItems?.()||[];const subtotal=api?.subtotal?.()||0;const type=form?.querySelector('input[name="deliveryType"]:checked')?.value;const fee=type!=='delivery'?0:!shippingConfigReady?null:shippingEnabled?(selectedQuote()?.cents??null):1000;$('#checkoutItemsCount').textContent=String(items.reduce((n,i)=>n+i.quantity,0));$('#checkoutSubtotal').textContent=fmt(subtotal);$('#checkoutDeliveryFee').textContent=fee===null?'A calcular':fmt(fee/100);$('#checkoutTotal').textContent=fee===null?'A calcular':fmt(subtotal+fee/100);}
  function syncPayState(){if(pay)pay.disabled=pilotOnly||paying||!age?.checked||(deliverySelected()&&(!shippingConfigReady||(shippingEnabled&&(!selectedQuote()||shippingQuote.sandbox))));}
  function setDelivery(type){const delivery=type==='delivery';$('#addressFields').hidden=!delivery;shippingFields.hidden=!delivery||!shippingEnabled;if(city)city.readOnly=delivery&&shippingEnabled;['#customerCep','#customerCity','#customerAddress','#customerNumber','#customerDistrict'].forEach(id=>{const el=$(id);if(el)el.required=delivery;});}
  window.addEventListener('cervejando:open-checkout',()=>{const wantsDelivery=$('input[name="cartDeliveryType"]:checked')?.value==='delivery';const radio=form?.querySelector(`input[name="deliveryType"][value="${wantsDelivery?'delivery':'pickup'}"]`);if(radio)radio.checked=true;setDelivery(wantsDelivery?'delivery':'pickup');clearQuote();if(age)age.checked=false;syncPayState();msg.textContent='';msg.className='checkout-message';if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');});
  close?.addEventListener('click',()=>dialog.close());dialog?.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
  form?.querySelectorAll('input[name="deliveryType"]').forEach(r=>r.addEventListener('change',()=>{setDelivery(r.value);clearQuote();}));
  age?.addEventListener('change',syncPayState);
  form?.addEventListener('submit',async e=>{
    e.preventDefault();const items=window.CervejandoCart?.getItems?.()||[];
    if(!items.length){msg.textContent='Seu carrinho está vazio.';msg.className='checkout-message error';return;}
    if(!age?.checked){msg.textContent='Confirme que você tem 18 anos ou mais para continuar.';msg.className='checkout-message error';syncPayState();return;}
    const fd=new FormData(form),deliveryType=fd.get('deliveryType');
    const quote=deliveryType==='delivery'&&shippingEnabled?selectedQuote():null;
    if(pilotOnly||paying||(deliveryType==='delivery'&&(!shippingConfigReady||(shippingEnabled&&(!quote||shippingQuote.sandbox)))))return;
    paying=true;
    syncPayState();
    const analytics=await Promise.resolve().then(()=>window.cervejandoAnalytics?.identity?.()).catch(()=>null)||{};
    const payload={customer:{name:String(fd.get('name')||'').trim(),phone:String(fd.get('phone')||'').trim(),email:String(fd.get('email')||'').trim()},delivery:{type:deliveryType,serviceId:quote?.id,quotedCents:quote?.cents,address:deliveryType==='delivery'?{cep:String(fd.get('cep')||'').trim(),city:String(fd.get('city')||'').trim(),street:String(fd.get('address')||'').trim(),number:String(fd.get('number')||'').trim(),district:String(fd.get('district')||'').trim(),complement:String(fd.get('complement')||'').trim()}:null},notes:String(fd.get('notes')||'').trim(),ageConfirmed:true,analytics,items:items.map(i=>({type:i.type||'beer',slug:i.slug,quantity:i.quantity}))};
    pay.disabled=true;pay.textContent='Preparando pagamento…';msg.textContent='Criando seu pedido com segurança…';msg.className='checkout-message';
    try{const response=await fetch('/api/create-checkout-session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const data=await response.json().catch(()=>({}));if(!response.ok){if(response.status===409&&quote)clearQuote();throw new Error(data.error||'Não foi possível iniciar o pagamento.');}if(!data.url)throw new Error('O provedor de pagamento não retornou uma URL.');sessionStorage.setItem('cervejando_last_order',JSON.stringify({orderCode:data.orderCode,createdAt:Date.now()}));location.href=data.url;}
    catch(err){paying=false;msg.textContent=err.message||'Não foi possível iniciar o pagamento.';msg.className='checkout-message error';pay.textContent='Ir para pagamento seguro';syncPayState();}
  });
  syncPayState();
})();
