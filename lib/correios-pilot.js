// Correios pilot: sandbox only; never purchases a label or authorizes an actual shipment.
// A 473 ml catalogue item is treated as a can for simulation only, not as proof of packaging.
const CATALOG_URL='https://cqtdrpwnjnetbcnuqtyv.supabase.co';
const CATALOG_KEY='sb_publishable_hY5y6tve470_iBtkQuQiLw_Vs38_nBy'; // public browser key, no service role
const buckets=new Map();
const err=(status,message)=>Object.assign(new Error(message),{shippingStatus:status});
function enabled(){return process.env.MELHOR_ENVIO_ENABLED==='true'}
function isSandbox(){return process.env.MELHOR_ENVIO_SANDBOX==='true'&&process.env.VERCEL_ENV!=='production'}
function rateLimit(ip){
  const now=Date.now(), key=String(ip||'unknown').split(',')[0].trim().slice(0,100);
  for(const [k,b] of buckets)if(b.until<=now)buckets.delete(k);
  if(buckets.size>=5000&&!buckets.has(key))throw err(429,'Aguarde alguns minutos e tente novamente.');
  const b=buckets.get(key)||{until:now+300000,count:0};
  if(++b.count>12)throw err(429,'Muitas cotações. Aguarde alguns minutos.');
  buckets.set(key,b);
}
async function getJson(url,init,message){
  let response;
  try{response=await fetch(url,init)}catch{throw err(503,message)}
  if(!response.ok)throw err(503,message);
  try{return await response.json()}catch{throw err(503,message)}
}
async function quote(body,ip){
  if(!enabled()||!isSandbox())throw err(403,'Piloto dos Correios disponível somente no ambiente de testes.');
  rateLimit(ip);
  const address=body.delivery?.address||{},cep=String(address.cep||'').trim().replace('-','');
  if(body.delivery?.type!=='delivery'||!/^\d{8}$/.test(cep))throw err(400,'Informe um CEP válido.');
  const items=body.items;
  if(!Array.isArray(items)||!items.length||items.length>30||items.some(i=>!i||typeof i.slug!=='string'||i.slug.length>120||!i.slug.trim()||!Number.isSafeInteger(i.quantity)||i.quantity<1||i.quantity>24))throw err(400,'Carrinho inválido.');
  const location=await getJson('https://viacep.com.br/ws/'+cep+'/json/',{signal:AbortSignal.timeout(5000)},'Não foi possível consultar o CEP agora.');
  if(location.erro||!location.ibge||!location.localidade||!location.uf)throw err(400,'CEP não encontrado.');
  const destination={cep,city:location.localidade,state:location.uf};
  if(String(location.ibge)==='3548906')return {destination,options:[{id:'local',label:'Entrega em São Carlos',cents:1000}],sandbox:true};
  const quantity=items.reduce((n,i)=>n+i.quantity,0);
  if(quantity>12||items.some(i=>i.type!=='beer'&&i.type!==undefined))throw err(422,'Neste piloto, simule apenas 1 a 12 cervejas avulsas em lata de 473 ml. Kits e vidro ainda não estão liberados.');
  const slugs=[...new Set(items.map(i=>i.slug.trim()))];
  const catalog=await getJson(CATALOG_URL+'/rest/v1/beers?select=slug,volume,price,brewery,stock_status&active=eq.true&slug=in.('+slugs.map(s=>'"'+s.replace(/["\\]/g,'\\$&')+'"').map(encodeURIComponent).join(',')+')',{headers:{apikey:CATALOG_KEY,Accept:'application/json'},signal:AbortSignal.timeout(5000)},'Não foi possível consultar o catálogo.');
  if(!Array.isArray(catalog))throw err(503,'Catálogo indisponível.');
  const beers=new Map(catalog.map(b=>[b.slug,b]));
  let subtotal=0;
  for(const item of items){
    const beer=beers.get(item.slug.trim());
    if(!beer||beer.stock_status==='sold_out'||!/^473(?:\s*ml)?$/i.test(String(beer.volume||'').trim()))throw err(422,'Selecione somente cervejas disponíveis de 473 ml para esta simulação.');
    const price=Number(beer.price);
    if(!Number.isFinite(price)||price<=0)throw err(422,'Produto sem preço para venda online.');
    const discount=String(beer.brewery||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes('vitruviana');
    subtotal+=(discount?Math.round(price*90)/100:price)*item.quantity;
  }
  const {MELHOR_ENVIO_TOKEN:token,MELHOR_ENVIO_ORIGIN_CEP:origin,MELHOR_ENVIO_CONTACT_EMAIL:email}=process.env;
  if(!token||!/^\d{8}$/.test(origin||'')||!email)throw err(503,'Credenciais do piloto do Melhor Envio não configuradas.');
  const ruleFields='loose_can_weight_g,loose_box_weight_g,loose_box_length,loose_box_width,loose_box_height,loose_box_capacity';
  const rules=await getJson(CATALOG_URL+'/rest/v1/site_settings?id=eq.1&select='+ruleFields,{headers:{apikey:CATALOG_KEY,Accept:'application/json'},signal:AbortSignal.timeout(5000)},'Não foi possível carregar a regra de embalagem.');
  const rule=Array.isArray(rules)?rules[0]:null;
  const can=Number(rule?.loose_can_weight_g),box=Number(rule?.loose_box_weight_g),capacity=Number(rule?.loose_box_capacity),width=Number(rule?.loose_box_width),height=Number(rule?.loose_box_height),length=Number(rule?.loose_box_length);
  if(![can,box,capacity].every(x=>Number.isSafeInteger(x)&&x>0)||can>5000||box>5000||capacity>12||![width,height,length].every(x=>Number.isFinite(x)&&x>0&&x<=100))throw err(503,'Regra de embalagem inválida. Revise o cadastro no admin.');
  if(quantity>capacity)throw err(422,'A regra de embalagem aceita até '+capacity+' latas.');
  const volume={width,height,length,weight:Math.ceil((quantity*can+box)/100)/10,insurance:Number(subtotal.toFixed(2))};
  const result=await getJson('https://sandbox.melhorenvio.com.br/api/v2/me/shipment/calculate',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
    headers:{Authorization:'Bearer '+token,'User-Agent':'Cervejando com Diego ('+email+')',Accept:'application/json','Content-Type':'application/json'},
    body:JSON.stringify({from:{postal_code:origin},to:{postal_code:cep},volumes:[volume],options:{receipt:false,own_hand:false},services:'1,2'})
  },'Não foi possível consultar os Correios no ambiente de testes.');
  if(!Array.isArray(result))throw err(503,'Cotação inválida dos Correios.');
  const options=result.filter(s=>[1,2].includes(Number(s.id))&&!s.error)
    .map(s=>({id:String(s.id),label:'Correios · '+(Number(s.id)===1?'PAC':'SEDEX')+' (simulação)',cents:Math.round(Number(s.custom_price??s.price)*100),days:Number(s.custom_delivery_time??s.delivery_time)}))
    .filter(s=>Number.isSafeInteger(s.cents)&&s.cents>0&&Number.isSafeInteger(s.days)&&s.days>0);
  return {destination,options,sandbox:true,package:{...volume,quantity},notice:'Cotação simulada; não autoriza o envio. Confirme a rota terrestre e o acondicionamento antes da liberação.'};
}
module.exports={enabled,isSandbox,quote};
