(()=>{
  'use strict';
  const $=s=>document.querySelector(s);
  const dialog=$('#checkoutDialog'),form=$('#checkoutForm'),close=$('#checkoutClose'),msg=$('#checkoutMessage'),pay=$('#checkoutPay'),age=$('#ageConfirmed');
  const fmt=v=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(v)||0);
  function syncSummary(){const api=window.CervejandoCart;const items=api?.getItems?.()||[];const subtotal=api?.subtotal?.()||0;const type=form?.querySelector('input[name="deliveryType"]:checked')?.value;const fee=type==='delivery'?10:0;$('#checkoutItemsCount').textContent=String(items.reduce((n,i)=>n+i.quantity,0));$('#checkoutSubtotal').textContent=fmt(subtotal);$('#checkoutDeliveryFee').textContent=fmt(fee);$('#checkoutTotal').textContent=fmt(subtotal+fee);}
  const terms=$('#legalTermsAccepted'),termsBox=$('#legalCheckout'),termsLink=$('#legalTermsLink');let legalVersion=null,legalLoading=false,legalFailed=false;
  function syncPayState(){if(pay)pay.disabled=!(age?.checked)||legalLoading||legalFailed||!!(legalVersion&&!terms?.checked);}
  async function loadTerms(){legalLoading=true;legalFailed=false;if(terms)terms.checked=false;syncPayState();try{const row=await window.cdLegalPolicy('termos');legalVersion=row?.id||null;termsBox.hidden=!legalVersion;terms.required=!!legalVersion;if(legalVersion)termsLink.href='/politicas?tipo=termos&v='+encodeURIComponent(legalVersion)}catch{legalFailed=true;msg.textContent='Não foi possível carregar os termos. Feche e reabra o checkout.';msg.className='checkout-message error'}finally{legalLoading=false;syncPayState()}}
  terms?.addEventListener('change',syncPayState);
  function setDelivery(type){const delivery=type==='delivery';$('#addressFields').hidden=!delivery;['#customerCep','#customerCity','#customerAddress','#customerNumber','#customerDistrict'].forEach(id=>{const el=$(id);if(el)el.required=delivery;});}
  window.addEventListener('cervejando:open-checkout',()=>{const wantsDelivery=$('input[name="cartDeliveryType"]:checked')?.value==='delivery';const radio=form?.querySelector(`input[name="deliveryType"][value="${wantsDelivery?'delivery':'pickup'}"]`);if(radio)radio.checked=true;setDelivery(wantsDelivery?'delivery':'pickup');syncSummary();if(age)age.checked=false;syncPayState();msg.textContent='';msg.className='checkout-message';loadTerms();if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');});
  close?.addEventListener('click',()=>dialog.close());dialog?.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
  form?.querySelectorAll('input[name="deliveryType"]').forEach(r=>r.addEventListener('change',()=>{setDelivery(r.value);syncSummary();}));
  age?.addEventListener('change',syncPayState);
  form?.addEventListener('submit',async e=>{
    e.preventDefault();const items=window.CervejandoCart?.getItems?.()||[];
    if(!items.length){msg.textContent='Seu carrinho está vazio.';msg.className='checkout-message error';return;}
    if(!age?.checked){msg.textContent='Confirme que você tem 18 anos ou mais para continuar.';msg.className='checkout-message error';syncPayState();return;}
    if(legalLoading||legalFailed||(legalVersion&&!terms?.checked)){msg.textContent='Leia e aceite os termos de compra para continuar.';syncPayState();return;}
    const fd=new FormData(form),deliveryType=fd.get('deliveryType');
    const analytics=await window.cervejandoAnalytics?.identity?.()||{};
    const payload={customer:{name:String(fd.get('name')||'').trim(),phone:String(fd.get('phone')||'').trim(),email:String(fd.get('email')||'').trim()},delivery:{type:deliveryType,address:deliveryType==='delivery'?{cep:String(fd.get('cep')||'').trim(),city:String(fd.get('city')||'').trim(),street:String(fd.get('address')||'').trim(),number:String(fd.get('number')||'').trim(),district:String(fd.get('district')||'').trim(),complement:String(fd.get('complement')||'').trim()}:null},notes:String(fd.get('notes')||'').trim(),ageConfirmed:true,legalTermsVersion:legalVersion,legalTermsAccepted:!!terms?.checked,analytics,items:items.map(i=>({type:i.type||'beer',slug:i.slug,quantity:i.quantity}))};
    pay.disabled=true;pay.textContent='Preparando pagamento…';msg.textContent='Criando seu pedido com segurança…';msg.className='checkout-message';
    try{const response=await fetch('/api/create-checkout-session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const data=await response.json().catch(()=>({}));if(!response.ok){if(response.status===409&&data.code==='LEGAL_TERMS_UPDATED')await loadTerms();throw new Error(data.error||'Não foi possível iniciar o pagamento.');}if(!data.url)throw new Error('O provedor de pagamento não retornou uma URL.');sessionStorage.setItem('cervejando_last_order',JSON.stringify({orderCode:data.orderCode,createdAt:Date.now()}));location.href=data.url;}
    catch(err){msg.textContent=err.message||'Não foi possível iniciar o pagamento.';msg.className='checkout-message error';pay.textContent='Ir para pagamento seguro';syncPayState();}
  });
  syncPayState();
})();
