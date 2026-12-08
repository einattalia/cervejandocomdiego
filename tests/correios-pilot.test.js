const test=require('node:test');
const assert=require('node:assert/strict');
const pilot=require('../lib/correios-pilot');
const env={MELHOR_ENVIO_ENABLED:'true',MELHOR_ENVIO_SANDBOX:'true',VERCEL_ENV:'preview',MELHOR_ENVIO_TOKEN:'fake-test-token',MELHOR_ENVIO_ORIGIN_CEP:'13571271',MELHOR_ENVIO_CONTACT_EMAIL:'teste@example.com'};
const data=(quantity=3,type='beer',cep='14010000')=>({action:'quote',items:[{type,slug:'can',quantity}],delivery:{type:'delivery',address:{cep}}});
let calls=[], catalogVolume='473 ml', local=false, response=[], rule;
const standardRule={loose_can_weight_g:490,loose_box_weight_g:620,loose_box_length:26.5,loose_box_width:20,loose_box_height:15.7,loose_box_capacity:12};
function setup(){
  Object.assign(process.env,env);calls=[];catalogVolume='473 ml';local=false;rule={...standardRule};
  response=[{id:1,name:'PAC',custom_price:'24.90',custom_delivery_time:4},{id:2,name:'SEDEX',custom_price:'42',custom_delivery_time:2},{id:3,name:'Jadlog',custom_price:'20',custom_delivery_time:5}];
  global.fetch=async(url,init)=>{
    calls.push({url,init});
    if(url.includes('viacep'))return {ok:true,json:async()=>({ibge:local?'3548906':'3543402',localidade:local?'São Carlos':'Ribeirão Preto',uf:'SP'})};
    if(url.includes('/rest/v1/beers'))return {ok:true,json:async()=>[{slug:'can',volume:catalogVolume,price:20,brewery:'Vitruviana',stock_status:'in_stock'}]};
    if(url.includes('/rest/v1/site_settings'))return {ok:true,json:async()=>rule?[rule]:[]};
    if(url.includes('sandbox.melhorenvio'))return {ok:true,json:async()=>response};
    throw new Error('Unexpected URL');
  };
}
test('PAC and SEDEX in sandbox only; quotes 3 cans in the same package',async()=>{
  setup();const result=await pilot.quote(data(),'ip1');
  assert.equal(result.sandbox,true);assert.equal(result.options.length,2);assert.deepEqual(result.options.map(s=>s.id),['1','2']);assert.equal(result.options[0].cents,2490);assert.equal(result.options[1].cents,4200);
  const payload=JSON.parse(calls.at(-1).init.body);
  assert.equal(payload.services,'1,2');assert.deepEqual(payload.volumes,[{width:20,height:15.7,length:26.5,weight:2.1,insurance:54}]);
});
test('12 cans use 6.5 kg in one package',async()=>{
  setup();const result=await pilot.quote(data(12),'ip2');assert.equal(result.package.weight,6.5);assert.equal(result.package.quantity,12);
});
test('reject kits and more than 12 units before any carrier request',async()=>{
  setup();await assert.rejects(pilot.quote(data(1,'kit'),'ip3'),{shippingStatus:422});
  await assert.rejects(pilot.quote(data(13),'ip3'),{shippingStatus:422});assert.equal(calls.length,2);
});
test('reject other volumes',async()=>{setup();catalogVolume='500 ml';await assert.rejects(pilot.quote(data(1),'ip4'),{shippingStatus:422});assert.equal(calls.length,2)});
test('local São Carlos retains R$ 10 and no carrier call',async()=>{
  setup();local=true;const result=await pilot.quote(data(1,'kit','13560000'),'ip5');assert.equal(result.options[0].cents,1000);assert.equal(result.sandbox,true);assert.equal(calls.length,1);
});
test('no production API calls',async()=>{
  setup();process.env.VERCEL_ENV='production';await assert.rejects(pilot.quote(data(),'ip6'),{shippingStatus:403});
  setup();process.env.MELHOR_ENVIO_SANDBOX='false';await assert.rejects(pilot.quote(data(),'ip6'),{shippingStatus:403});assert.equal(calls.length,0);
});
test('no unsupported services shown',async()=>{setup();response=[{id:1,error:'unavailable'},{id:2,error:'unavailable'},{id:3,custom_price:25,custom_delivery_time:2}];const result=await pilot.quote(data(1),'ip7');assert.deepEqual(result.options,[])});

test('uses changed admin rule and accepts legacy volume 473',async()=>{setup();catalogVolume='473';rule.loose_can_weight_g=500;rule.loose_box_weight_g=700;rule.loose_box_length=30;const result=await pilot.quote(data(3),'ip8');assert.equal(result.package.weight,2.2);assert.equal(result.package.length,30)});
test('rejects quantity beyond configurable capacity',async()=>{setup();rule.loose_box_capacity=6;await assert.rejects(pilot.quote(data(7),'ip9'),{shippingStatus:422});assert.ok(!calls.some(c=>c.url.includes('sandbox.melhorenvio')))});
test('fails closed if admin rule missing',async()=>{setup();rule=null;await assert.rejects(pilot.quote(data(1),'ip10'),{shippingStatus:503});assert.ok(!calls.some(c=>c.url.includes('sandbox.melhorenvio')))});
