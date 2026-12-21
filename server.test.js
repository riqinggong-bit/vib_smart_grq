const{test}=require('node:test');const assert=require('node:assert/strict');const{createServer,parsePlan,parsePage,resumeProject,signAccountSession,readSignedAccountSession,marketplaceResults,productMatchScore,ensureProductImageSection}=require('./server');
const facts=[{id:'team',statement:'两人团队',kind:'user',status:'provided',source:'用户 Query'}];
const variants=Array.from({length:7},(_,i)=>({title:'方案'+i,audience:'人群'+i,focus:'重点'+i,outcome:'结果'+i,outline:['目标','过程','验收'+i],layout:['hand','terminal','magazine','ice','minimal','app','neon'][i],components:['comparison']}));
const plan={title:'七个方案',taskType:'规划',constraints:['两人'],sharedFacts:facts,variants};
const base={title:'结果',subtitle:'副标题',summary:'摘要',sections:Array.from({length:3},(_,i)=>({type:i?'checklist':'calculator',heading:'模块'+i,intro:'说明',items:i?['任务']:['sum'],rows:i?[]:[['名称','初值','最小值','最大值','步长','单位'],['预算','10','0','100','1','元']],resultLabel:i?'':'总计',factIds:['team'],links:i===1?[{label:'候选品牌',query:'候选品牌 型号',channel:'jd'}]:[],media:[]}))};
const wrap=x=>({output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(x)}]}]});
test('协议校验七种形态、共享事实和统一交互页面',()=>{const parsedPlan=parsePlan(wrap(plan));assert.equal(parsedPlan.variants.length,7);assert.equal(new Set(parsedPlan.variants.map(x=>x.layout)).size,7);const parsed=parsePage(wrap(base));assert.equal(parsed.sections[0].formula,'sum');assert.equal(parsed.sections[0].fields[0].value,10);assert.throws(()=>parsePlan(wrap({...plan,variants:variants.slice(1)})));assert.throws(()=>parsePage(wrap({...base,sections:[]})))});
test('异常重复文本会被清理并限制长度',()=>{const noisy=structuredClone(plan);noisy.variants[0].outcome='体验'.repeat(200);const parsed=parsePlan(wrap(noisy));assert.ok(parsed.variants[0].outcome.length<=80);assert.equal(parsed.variants[0].outcome,'体验')});
test('历史页面重新打开时会换取新的有效会话',()=>{const restored=resumeProject({id:'saved',query:'原始需求',plan,page:base,variantIndex:2});assert.match(restored.plan.sessionId,/^[a-f0-9-]{36}$/);assert.notEqual(restored.plan.sessionId,plan.sessionId);assert.equal(restored.page.title,'结果')});
test('只提交 Query 尚未打开类别时也能恢复历史会话',()=>{const restored=resumeProject({id:'draft',query:'待选择方案',plan,page:null,variantIndex:0});assert.match(restored.plan.sessionId,/^[a-f0-9-]{36}$/);assert.equal(restored.page,null)});
test('GEO SSO 签名会话不依赖服务器内存且拒绝篡改',()=>{const value=signAccountSession({userId:'1014',user:{id:'1014',username:'user_test'},source:'sso',created:Date.now()});assert.equal(readSignedAccountSession(value).userId,'1014');assert.equal(readSignedAccountSession(value.slice(0,-1)+(value.endsWith('x')?'y':'x')),null);assert.equal(readSignedAccountSession(value+'.extra'),null);assert.equal(readSignedAccountSession(value+'='),null);const password=signAccountSession({userId:'1014',user:{id:'1014'},source:'password',created:Date.now()});assert.equal(readSignedAccountSession(password),null)});
test('GEO 登录、Token 会话和 meta 验证通过 HttpOnly Cookie 对齐',async()=>{const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}`,realFetch=global.fetch;global.fetch=async(target,options={})=>{if(String(target).endsWith('/api/auth/login')){assert.deepEqual(JSON.parse(options.body),{username:'13800000000',password:'secret'});return new Response(JSON.stringify({code:0,data:{token:{access_token:'geo-token'},user:{id:'user-7',phone:'13800000000',nickname:'测试用户'}}}),{status:200})}if(String(target).endsWith('/api/geo/meta')){assert.equal(options.headers.Authorization,'Bearer geo-token');return new Response(JSON.stringify({code:0,data:{service:'geo'}}),{status:200})}throw Error('unexpected '+target)};try{const login=await realFetch(url+'/api/account/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'13800000000',password:'secret'})});assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];assert.match(login.headers.get('set-cookie'),/HttpOnly/);const me=await realFetch(url+'/api/account/me',{headers:{Cookie:cookie}});assert.equal(me.status,200);const profile=await me.json();assert.equal(profile.user.id,'user-7');assert.equal(profile.user.displayName,'测试用户');const logout=await realFetch(url+'/api/account/logout',{method:'POST',headers:{Cookie:cookie}});assert.equal(logout.status,200)}finally{global.fetch=realFetch;await new Promise(r=>server.close(r))}});
test('GEO 一次性 SSO ticket 会在服务端兑换并建立本地会话',async()=>{const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}`,realFetch=global.fetch;let verifyCalls=0;global.fetch=async(target,options={})=>{assert.ok(String(target).endsWith('/api/auth/sso/verify'));verifyCalls++;assert.deepEqual(JSON.parse(options.body),{ticket:'ticket-once'});return new Response(JSON.stringify({code:0,data:{user:{id:1014,uid:'u_ad9e287d',username:'user_test',display_name:'SSO 用户',role:2,status:1},ticket_scope:{target:'liquid-web'}}}),{status:200})};try{const exchange=await realFetch(url+'/api/account/sso',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticket:'ticket-once'})});assert.equal(exchange.status,200);assert.equal(verifyCalls,1);const cookie=exchange.headers.get('set-cookie').split(';')[0];const profile=await(await realFetch(url+'/api/account/me',{headers:{Cookie:cookie}})).json();assert.equal(profile.authenticated,true);assert.equal(profile.user.id,'1014');assert.equal(profile.user.uid,'u_ad9e287d');assert.equal(profile.user.role,2);assert.equal(verifyCalls,1)}finally{global.fetch=realFetch;await new Promise(r=>server.close(r))}});
test('策划、七种形态共享正文、缓存和刷新恢复接口',async()=>{const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}`,realFetch=global.fetch,oldKey=process.env.OPENAI_API_KEY;let calls=0;process.env.OPENAI_API_KEY='test';global.fetch=async(target,options)=>{calls++;const b=JSON.parse(options.body),input=b.input||b.contents?.[0].parts[0].text;let result=plan;if(input.trim().startsWith('{')){const ctx=JSON.parse(input);assert.equal(ctx.originalQuery,'两人三天完成');assert.deepEqual(ctx.sharedFacts,facts);result={...base,title:'统一答案'}}const text=JSON.stringify(result);return new Response(JSON.stringify(target.includes('googleapis')?{candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]}:{output:[{type:'message',content:[{type:'output_text',text}]}]}))};const post=(route,body)=>realFetch(url+route,{method:'POST',body:JSON.stringify(body)});try{const health=await realFetch(url+'/api/health');assert.match(health.headers.get('content-security-policy'),/img-src 'self' data: https:/);const p=await(await post('/api/plan',{query:'两人三天完成'})).json();assert.equal(p.variants.length,7);const one=await(await post('/api/page',{sessionId:p.sessionId,variantIndex:0})).json(),two=await(await post('/api/page',{sessionId:p.sessionId,variantIndex:1})).json();assert.deepEqual(one,two);await post('/api/page',{sessionId:p.sessionId,variantIndex:0});assert.equal(calls,2);const restored=await realFetch(url+'/api/session/'+p.sessionId);assert.equal(restored.status,200);const saved=await restored.json();assert.equal(saved.pages['0'].title,'统一答案');assert.equal(saved.pages['1'].title,'统一答案');assert.deepEqual(saved.sharedFacts,facts);assert.equal((await post('/api/page',{sessionId:'bad',variantIndex:0})).status,410);assert.equal((await realFetch(url+'/.env')).status,404)}finally{global.fetch=realFetch;if(oldKey===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=oldKey;await new Promise(r=>server.close(r))}});
test('京东淘宝搜索结果只生成详情页候选并继续实体匹配',()=>{const jd=marketplaceResults('<li data-name="米家空气净化器 4 Pro H"><a href="//item.jd.com/100123456789.html">商品</a></li>','jd');assert.equal(jd[0].url,'https://item.jd.com/100123456789.html');assert.ok(productMatchScore(jd[0].title,'米家空气净化器 4 Pro H').score>=60);const tb=marketplaceResults('{"raw_title":"米家空气净化器 4 Pro H","detail_url":"https:\\/\\/detail.tmall.com\\/item.htm?id=987654321&skuId=1"}','taobao');assert.equal(tb[0].url,'https://detail.tmall.com/item.htm?id=987654321');assert.ok(productMatchScore(tb[0].title,'米家空气净化器 4 Pro H').score>=60)});
test('跨领域评测集覆盖五类基础任务和商品决策',()=>{const data=require('./evaluation-cases.json');assert.equal(data.cases.length,6);for(const type of ['比较','规划','计算','解释','分析','商品决策'])assert.ok(data.cases.some(x=>x.type===type));assert.ok(data.cases.every(x=>x.expectedComponents.length&&x.mustPreserve.length))});


test('规划预算表不会被当作商品，真实商品比较仍然生成图片模块',()=>{
 const budget={type:'table',heading:'1000元预算精细化分配表',rows:[['预算项目','拟采购服务/资源','预估金额(元)','预算占比','主要用途说明'],['网络与云加速','CDN流量包','400','40%','加速']]};
 const query='两人团队用三天完成网页优化，预算1000元，请给出任务计划、预算分配和验收清单';
 const result=ensureProductImageSection({sections:[budget,{type:'product_image',media:[]}]},{taskType:'项目管理与执行规划'},query);
 assert.deepEqual(result.sections,[budget]);
 const comparison={type:'comparison',rows:[['对比维度','海尔冰箱 BCD-500','美的冰箱 BCD-480'],['容量','500L','480L']]};
 const shopping=ensureProductImageSection({sections:[budget,comparison]},{taskType:'商品决策'},'比较两款冰箱，预算5000元');
 assert.deepEqual(shopping.sections.find(s=>s.type==='product_image').media.map(x=>x.entity),['海尔冰箱 BCD-500','美的冰箱 BCD-480']);
 const rowComparison={type:'table',rows:[['候选商品','价格','容量'],['海尔冰箱 BCD-500','4000','500L'],['美的冰箱 BCD-480','3800','480L']]};
 assert.equal(ensureProductImageSection({sections:[rowComparison]},{taskType:'商品决策'},'选购冰箱').sections[0].media.length,2);
});

test('space simulator normalizes invalid dimensions and keeps unknowns editable',()=>{
 const {normalizeSpaceRows}=require('./server');
 const rows=normalizeSpaceRows([['名称','角色','长','宽','高','数量'],['冰箱','option','60','40','35','1'],['帐篷','cargo','','-2','30','2'],['行李','cargo','30','20','20','100']]);
 assert.deepEqual(rows[1],['可用空间','space','','','','1']);
 assert.deepEqual(rows[3],['帐篷','cargo','','','30','2']);
 assert.equal(rows[4][5],'20');
});

test('space simulator selects one candidate, rotates boxes and rejects missing or excessive dimensions',()=>{
 const {pack}=require('./space-simulator');
 const rows=[['后备箱','space','100','60','50','1'],['A','option','60','70','30','1'],['B','option','40','40','60','1'],['椅子','cargo','30','30','20','2'],['帐篷','cargo','','20','20','1']];
 const a=pack(rows,0);
 assert.equal(a.ready,true);
 assert.equal(a.placed.length,3);
 assert.equal(a.placed.find(p=>p.name==='A').length,70);
 assert.equal(a.unknown.length,1);
 assert.equal(a.unplaced.length,0);
 const b=pack(rows,1);
 assert.equal(b.unplaced[0].name,'B');
 assert.equal(b.placed.some(p=>p.name==='A'),false);
 assert.equal(pack([['后备箱','space','','60','50','1']],0).ready,false);
 for(const p of a.placed)for(const q of a.placed){
  if(p!==q)assert.ok(p.x+p.length<=q.x||q.x+q.length<=p.x||p.y+p.width<=q.y||q.y+q.width<=p.y);
 }
});

test('public product image index requires an exact model and a matching brand',()=>{
 const {indexedProductSource}=require('./server');
 assert.equal(indexedProductSource('冰虎 Alpicool TW35 车载冰箱').model,'TW35');
 assert.equal(indexedProductSource('英得尔 T20S').model,'T20S');
 assert.equal(indexedProductSource('冰虎 C20S'),null);
 assert.equal(indexedProductSource('其他品牌 TW35'),null);
 assert.equal(indexedProductSource('ICECO J20L'),null);
 assert.ok(indexedProductSource('Alpicool TA55').sourceUrl.startsWith('https://'));
 assert.equal(indexedProductSource('Aqara Hub M2').model,'M2');
 assert.equal(indexedProductSource('Aqara Hub M200'),null);
 assert.equal(indexedProductSource('小米智能多模网关 2').model,'Smart Home Hub 2');
 assert.equal(indexedProductSource('Xiaomi Smart Home Hub 2').model,'Smart Home Hub 2');
});

test('product images reject tiny protocol logos and narrow banners',()=>{
 const {isUsableProductImage}=require('./server');
 function pngHeader(width,height){
  const bytes=Buffer.alloc(24);
  Buffer.from('89504e470d0a1a0a','hex').copy(bytes);
  bytes.writeUInt32BE(13,8);bytes.write('IHDR',12);bytes.writeUInt32BE(width,16);bytes.writeUInt32BE(height,20);
  return {buffer:bytes,mimeType:'image/png'};
 }
 assert.equal(isUsableProductImage(pngHeader(98,98)),false);
 assert.equal(isUsableProductImage(pngHeader(800,100)),false);
 assert.equal(isUsableProductImage(pngHeader(255,224)),true);
 assert.equal(isUsableProductImage({buffer:Buffer.from('not an image')}),false);
});

test('verified product dimensions update the simulator and comparison while preserving user supplied dimensions',()=>{
 const {applyProductDimensions}=require('./server');
 const rows=[['物品名称','角色','长度cm','宽度cm','高度cm','数量'],['后备箱','space','100','105','75','1'],['冰虎 Alpicool C20','option','57','32','32','1'],['ICECO J20','option','60','32','32','1']];
 const page={sections:[{type:'comparison',rows:[['对比维度','冰虎 Alpicool C20','ICECO J20'],['外形尺寸(cm)','57×32×32','60×32×32']]},{type:'space_simulator',intro:'尺寸待实测。',rows}]};
 const result=applyProductDimensions(page,{sharedFacts:[{kind:'user',statement:'ICECO J20 实测机身尺寸60×32×32厘米'}]});
 assert.deepEqual(result.sections[1].rows[2].slice(2,5),['59.8','32','32']);
 assert.deepEqual(result.sections[1].rows[3].slice(2,5),['60','32','32']);
 assert.equal(result.sections[0].rows[1][1],'59.8×32×32');
 assert.equal(result.sections[1].dimensionReferences.length,1);
});

test('historical product image retry accepts only a concrete entity and matches the legacy Xiaomi label',async()=>{
 const {indexedProductSource}=require('./server');
 assert.equal(indexedProductSource('小米 米家多模网关2').model,'Smart Home Hub 2');
 const server=createServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url=`http://127.0.0.1:${server.address().port}/api/product-image`;
 try{
  for(const payload of [{},{entity:'预算'},{entity:'x'.repeat(81)}]){
   const response=await fetch(url,{method:'POST',body:JSON.stringify(payload),headers:{'Content-Type':'application/json'}});
   assert.equal(response.status,400);
  }
 }finally{await new Promise(resolve=>server.close(resolve));}
});
