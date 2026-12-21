const layouts={
  hand:['手账决策本','把推理、比较和结论写成一页手账'],
  terminal:['双区分析台','用终端视角查看约束、数据与判断'],
  magazine:['专题编辑部','用杂志叙事读懂完整答案'],
  ice:['ICE. 速览报','先看结论，再快速扫描关键证据'],
  minimal:['留白阅读页','去掉干扰，专注逻辑和行动清单'],
  app:['任务工作台','把答案变成可勾选、可调整的操作台'],
  neon:['数据驾驶舱','用指标与图表掌握决策重点']
};

const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({
  '&':'&amp;',
  '<':'&lt;',
  '>':'&gt;',
  '"':'&quot;',
  "'":'&#39;'
}[c]));

const clip=(v,n)=>{
  const s=String(v||'').replace(/\s+/g,' ').trim();
  return s.length>n?s.slice(0,n-1)+'…':s;
};

const imageFiles=[];
let plan,page,query='',active=-1,busy=false,checks=new Set();
let currentProjectId='',historyLoaded=false,historyEnabled=false;
let projectHasPage=false;

const pages=new Map();
const checksets=new Map();
const controls=new Map();

const storeKey='liquid-web-v7';
const userKey='liquid-web-user';

function userId(){
  let value=localStorage.getItem(userKey);

  if(!value){
    value=crypto.randomUUID();
    localStorage.setItem(userKey,value);
  }

  return value;
}

function userHeaders(extra={}){
  return {
    ...extra,
    'X-Liquid-User':userId()
  };
}

$('#history-open').hidden=true;

let accountUser=null;
const accountButton=document.createElement('button');
accountButton.id='account-open';
accountButton.className='account-entry';
accountButton.type='button';
accountButton.textContent='登录 GEO 账号';
document.body.append(accountButton);

function updateAccount(user){
  accountUser=user||null;
  const signedIn=Boolean(accountUser);
  $('#account-login').hidden=signedIn;
  $('#account-profile').hidden=!signedIn;
  accountButton.textContent=signedIn
    ? accountUser.displayName||accountUser.username||'已登录'
    : '登录 GEO 账号';
  accountButton.title=signedIn?'查看 GEO 账号':'登录 GEO 账号';
  if(signedIn){
    $('#account-name').textContent=
      accountUser.displayName||accountUser.username||'GEO 用户';
    $('#account-identity').textContent=
      accountUser.username||accountUser.email||`ID: ${accountUser.id}`;
  }
}

async function loadAccount(){
  try{
    const response=await fetch('/api/account/me');
    const data=await response.json();
    updateAccount(response.ok&&data.authenticated?data.user:null);
  }catch{
    updateAccount(null);
  }
}

async function bootstrapAccount(){
  const url=new URL(location.href);
  const ticket=url.searchParams.get('sso_ticket');
  if(!ticket){
    await loadAccount();
    return;
  }

  url.searchParams.delete('sso_ticket');
  window.history.replaceState(null,'',url.pathname+url.search+url.hash);

  try{
    const response=await fetch('/api/account/sso',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({ticket})
    });
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'GEO 免登录失败。');
    updateAccount(data.user);
    currentProjectId='';
    projectHasPage=false;
    save();
    autoSaveCurrentProject();
  }catch(ssoError){
    updateAccount(null);
    $('#account-error').textContent=ssoError.message;
    $('#account-dialog').showModal();
  }
}

accountButton.onclick=()=>$('#account-dialog').showModal();
$('#account-close').onclick=()=>$('#account-dialog').close();
$('#account-dialog').onclick=event=>{
  if(event.target===$('#account-dialog'))$('#account-dialog').close();
};

$('#account-form').onsubmit=async event=>{
  event.preventDefault();
  const submit=$('#account-submit');
  const error=$('#account-error');
  error.textContent='';
  submit.disabled=true;
  submit.textContent='正在登录…';
  try{
    const response=await fetch('/api/account/login',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        username:$('#account-username').value.trim(),
        password:$('#account-password').value
      })
    });
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'登录失败。');
    updateAccount(data.user);
    $('#account-password').value='';
    currentProjectId='';
    projectHasPage=false;
    save();
    autoSaveCurrentProject();
    $('#account-dialog').close();
  }catch(loginError){
    error.textContent=loginError.message;
  }finally{
    submit.disabled=false;
    submit.textContent='登录';
  }
};

$('#account-logout').onclick=async()=>{
  const button=$('#account-logout');
  button.disabled=true;
  try{
    await fetch('/api/account/logout',{method:'POST'});
    updateAccount(null);
    currentProjectId='';
    projectHasPage=false;
    save();
    $('#account-dialog').close();
  }finally{
    button.disabled=false;
  }
};

bootstrapAccount();

function go(id){
  ['start','selection','result','history'].forEach(x=>{
    $('#'+x).classList.toggle(
      'hidden',
      x!==id
    );
  });

  scrollTo(0,0);
}

function save(){
  if(!plan)return;

  localStorage.setItem(
    storeKey,
    JSON.stringify({
      plan,
      query,
      pages:Object.fromEntries(pages),
      checks:Object.fromEntries(
        [...checksets].map(
          ([k,v])=>[k,[...v]]
        )
      ),
      controls:Object.fromEntries(
        controls
      ),
      active,
      currentProjectId,
      projectHasPage,
      showResult:
        !$('#result')
          .classList
          .contains('hidden')
    })
  );
}

/* =========================================================
   七种方案预览
========================================================= */

function preview(layout,title){
  const [name]=layouts[layout];

  if(layout==='terminal'){
    return `
      <div class="pv terminal-pv">
        <code>TASK_ANALYSIS_V2.0</code>
        <i></i>
        <i></i>
        <b>▂▅▃▇▆</b>
      </div>
    `;
  }

  if(layout==='magazine'){
    return `
      <div class="pv magazine-pv">
        <em>
          双<br>
          面<br>
          决<br>
          策
        </em>

        <small>
          ISSUE 01
        </small>
      </div>
    `;
  }

  if(layout==='ice'){
    return `
      <div class="pv ice-pv">
        <b>
          ICE.
        </b>

        <small>
          NO. 01 / BRIEF
        </small>
      </div>
    `;
  }

  if(layout==='minimal'){
    return `
      <div class="pv minimal-pv">
        <small>
          Answer · Focus
        </small>

        <i></i>
        <i></i>
      </div>
    `;
  }

  if(layout==='app'){
    return `
      <div class="pv app-pv">
        <span>
          ▣ 任务总览
        </span>

        <div>
          ✓ 核心结论
          <i>查看</i>
        </div>
      </div>
    `;
  }

  if(layout==='neon'){
    return `
      <div class="pv neon-pv">
        <b>✣</b>

        <span>
          FACTS　◆◆◆
          <br>
          STATUS　READY
        </span>
      </div>
    `;
  }

  return `
    <div class="pv hand-pv">
      <b>
        📝 ${esc(clip(title||name,11))} ♥
      </b>

      <small>
        #just for you
      </small>

      <i></i>
    </div>
  `;
}

function renderPlans(){
  if(!plan)return;

  $('#form-grid').innerHTML=
    plan.variants
      .map((v,i)=>{
        const meta=layouts[v.layout];

        return `
          <button
            class="form"
            data-variant="${i}"
            ${busy?'disabled':''}
          >
            ${preview(v.layout,v.title)}

            <div class="form-meta">
              <b>
                ${esc(meta[0])}
              </b>

              <span>
                ${esc(v.layout)}
              </span>
            </div>

            <div class="tags">
              ${
                v.components
                  .slice(0,3)
                  .map(
                    x=>`<i>${esc(x)}</i>`
                  )
                  .join('')
              }
            </div>

            <p>
              ${
                esc(
                  clip(
                    v.focus||meta[1],
                    62
                  )
                )
              }
            </p>

            <footer>
              <span>
                ${
                  pages.has(i)
                    ? '● 已生成'
                    : '✦ 同一份答案'
                }
              </span>

              <strong>
                ${
                  busy&&active===i
                    ? '生成中…'
                    : '立即进入 →'
                }
              </strong>
            </footer>
          </button>
        `;
      })
      .join('');
}

/* =========================================================
   Facts / Evidence
========================================================= */

function factStatus(f){
  if(f.kind==='user'){
    return '用户提供';
  }

  if(f.kind==='assumption'){
    return '假设';
  }

  if(f.kind==='calculation'){
    return '计算';
  }

  return f.status==='verified'
    ? '已核实'
    : '待核实';
}

function evidenceList(f){
  const ev=
    Array.isArray(f.evidence)
      ? f.evidence
      : [];

  if(!ev.length){
    return `
      <div class="evidence-empty">
        这条信息暂未取得可反查网页证据，
        不能当作已核实外部事实。
      </div>
    `;
  }

  return `
    <div class="evidence-list">
      ${
        ev.map(x=>`
          <article>
            <div>
              <b>
                ${esc(x.title||'网页来源')}
              </b>

              <i>
                ${esc(x.sourceType||'web')}
              </i>
            </div>

            ${
              x.snippet
                ? `
                  <blockquote>
                    ${esc(x.snippet)}
                  </blockquote>
                `
                : ''
            }

            <small>
              检索时间：
              ${
                esc(
                  (x.retrievedAt||'')
                    .replace('T',' ')
                    .slice(0,19)
                )
              }
            </small>

            <a
              href="${esc(x.url)}"
              target="_blank"
              rel="noopener noreferrer"
            >
              查看原始网页 →
            </a>
          </article>
        `).join('')
      }
    </div>
  `;
}

function factNote(ids=[]){
  const fs=
    (plan.sharedFacts||[])
      .filter(
        f=>ids.includes(f.id)
      );

  if(!fs.length){
    return '';
  }

  return `
    <details class="fact-note">
      <summary>
        🔎 查看依据 · ${fs.length} 条事实
      </summary>

      ${
        fs.map(f=>`
          <details class="claim">
            <summary>
              <b class="status-${esc(f.status)}">
                ${esc(factStatus(f))}
              </b>

              <span>
                ${esc(f.statement)}
              </span>
            </summary>

            ${evidenceList(f)}
          </details>
        `).join('')
      }
    </details>
  `;
}

/* =========================================================
   通用组件
========================================================= */

function productLabelKey(value){
  return normalizeProductText(String(value||'').replace(/[（(](?:主推|备选|首选|推荐|推荐款|次选)[）)]\s*$/,'').trim()).replace(/^小米米家/,'米家').replace(/^绿米aqara/,'aqara');
}

function productMediaForText(value){
  const text=productLabelKey(value);
  if(text.length<3)return null;
  return (page?.sections||[]).filter(s=>s.type==='product_image')
    .flatMap(s=>s.media||[]).find(m=>{
      const name=productLabelKey(m.entity||m.title);
      return m.url&&name.length>=3&&(text===name||text===productLabelKey(m.title));
    })||null;
}

function productThumbnail(value){
  const media=productMediaForText(value);
  return media?`<img class="comparison-thumb" src="${esc(media.url)}" alt="${esc(media.entity||media.title)}" loading="lazy" referrerpolicy="no-referrer">`:'';
}

function mainProductDetails(media){
  const name=productLabelKey(media.entity||media.title);
  const sections=(page?.sections||[]).filter(s=>['table','comparison'].includes(s.type));
  for(const section of sections){
    const [header,...rows]=section.rows||[];
    if(!header)continue;
    const row=rows.find(r=>productLabelKey(r[0])===name);
    if(row)return header.slice(1,5).map((label,i)=>[label,row[i+1]]).filter(pair=>pair[1]);
    const col=header.findIndex(cell=>productLabelKey(cell)===name);
    if(col>0)return rows.slice(0,4).map(r=>[r[0],r[col]]).filter(pair=>pair[1]);
  }
  return [];
}

function simulatorMarkup(section){
  const key='space:'+page.sections.indexOf(section);
  const stored=(controls.get(-1)||{})[key]||{};
  const rows=section.rows||[];
  const entries=rows.slice(1);
  const options=entries.filter(row=>row[1]==='option');
  const selected=Number(stored.selected)||0;
  const dimensionNames=['长','宽','高'];
  return `<div class="space-simulator" data-space-key="${esc(key)}">
    ${options.length?`<div class="space-options" role="group" aria-label="选择候选方案">${options.map((row,i)=>`<button type="button" data-space-option="${i}" aria-pressed="${i===selected}">${esc(row[0])}</button>`).join('')}</div>`:''}
    <p class="space-note">按实际可用矩形空间与物品外部尺寸估算，允许水平旋转，不叠放。请核实尺寸、开口及不规则结构。</p>
    ${section.dimensionReferences?.length?`<p class="space-sources">已核对的外形尺寸来源：${section.dimensionReferences.map(ref=>`<a href="${esc(ref.url)}" target="_blank" rel="noopener noreferrer">${esc(ref.entity)}</a>`).join(' · ')}</p>`:''}
    <div class="space-fields">${entries.map((row,i)=>`<div class="space-item" data-space-row="${i}" data-role="${esc(row[1])}" data-name="${esc(row[0])}" ${row[1]==='option'&&options.indexOf(row)!==selected?'hidden':''}>
       <strong>${esc(row[0])}</strong><div>${dimensionNames.map((label,j)=>`<label>${label} (cm)<input type="number" min="0" max="10000" step="0.1" data-space-dimension="${j}" value="${esc(stored.values?.[i]?.[j]??row[j+2]??'')}" placeholder="待核实"></label>`).join('')}${row[1]==='cargo'?`<label>数量<input type="number" min="1" max="20" step="1" data-space-dimension="3" value="${esc(stored.values?.[i]?.[3]??row[5]??'1')}"></label>`:''}</div>
    </div>`).join('')}</div>
    <div class="space-result" aria-live="polite"></div><div class="space-floor" aria-label="俯视装载示意图"></div>
  </div>`;
}

function updateSpaceSimulator(box,persist=false){
  const optionButtons=[...box.querySelectorAll('[data-space-option]')];
  const selected=Math.max(0,optionButtons.findIndex(button=>button.getAttribute('aria-pressed')==='true'));
  const entries=[...box.querySelectorAll('[data-space-row]')];
  const values=entries.map(entry=>[...entry.querySelectorAll('input')].map(input=>input.value));
  const rows=entries.map((entry,i)=>[entry.dataset.name,entry.dataset.role,...values[i]]);
  const optionEntries=entries.filter(entry=>entry.dataset.role==='option');
  optionEntries.forEach((entry,i)=>{entry.hidden=i!==selected;});
  const result=SpaceSimulator.pack(rows,selected);
  const status=box.querySelector('.space-result'),floor=box.querySelector('.space-floor');
  if(!result.ready){
    status.textContent='请填写可用空间的实际长、宽、高，开始模拟。';
    floor.innerHTML='';
  }else{
    const area=result.length*result.width;
    const used=Math.round(result.usedArea/area*100);
    const missing=result.unknown.map(p=>p.name);
    const outside=result.unplaced.map(p=>p.name);
    status.textContent=`已放置 ${result.placed.length}/${result.total} 件 · 地面占用 ${used}% · 已知物品体积 ${Math.round(result.volume)} L`+(outside.length?` · 当前摆法未放入：${outside.join('、')}`:'')+(missing.length?` · 尺寸待补充：${missing.join('、')}`:'')+(!outside.length&&!missing.length?' · 矩形估算可放置':'');
    floor.style.aspectRatio=`${result.length}/${result.width}`;
    floor.innerHTML=result.placed.map(p=>`<div class="space-piece ${p.role==='option'?'space-product':''}" style="left:${p.x/result.length*100}%;top:${p.y/result.width*100}%;width:${p.length/result.length*100}%;height:${p.width/result.width*100}%" title="${esc(p.name)}"><span>${esc(p.name)}</span></div>`).join('');
  }
  if(persist){
    controls.set(-1,{...(controls.get(-1)||{}),[box.dataset.spaceKey]:{selected,values}});
    save();
  }
}

function table(rows,pick=false){
  if(!rows?.length){
    return '';
  }

  const headers=
    rows[0]
      .map(x=>String(x||''));

  return `
    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            ${
              rows[0]
                .map(
                  x=>`<th>${productThumbnail(x)}${esc(x)}</th>`
                )
                .join('')
            }
          </tr>
        </thead>

        <tbody>
          ${
            rows.slice(1)
              .map((r,i)=>`
                <tr
                  ${
                    pick
                      ? `tabindex="0" data-choice="${i}"`
                      : ''
                  }
                >
                  ${
                    r.map((x,j)=>`
                      <td data-label="${esc(headers[j]||'字段')}">
                        ${
                          j===0
                            ? productThumbnail(x)+'<b>'+esc(x)+'</b>'
                            : productThumbnail(x)+esc(x)
                        }
                      </td>
                    `).join('')
                  }
                </tr>
              `)
              .join('')
          }
        </tbody>
      </table>
    </div>

    ${
      pick
        ? `
          <p class="choice-result">
            点击一行，标记你的选择
          </p>
        `
        : ''
    }
  `;
}

function calculator(s,n){
  return `
    <div
      class="calculator"
      data-formula="${s.formula}"
      data-label="${esc(s.resultLabel)}"
    >
      ${
        s.fields.map((f,i)=>`
          <label>
            <span>
              ${esc(f.label)}
            </span>

            <output>
              ${f.value} ${esc(f.unit)}
            </output>

            <input
              type="range"
              min="${f.min}"
              max="${f.max}"
              step="${f.step}"
              value="${f.value}"
              data-field="${n}-${i}"
              data-unit="${esc(f.unit)}"
            >
          </label>
        `).join('')
      }

      <strong class="calc-result"></strong>
    </div>
  `;
}

function chart(rows){
  if(
    !rows||
    rows.length<2
  ){
    return '';
  }

  const vals=
    rows.slice(1)
      .map(
        r=>Number(r[1])||0
      );

  const max=
    Math.max(
      1,
      ...vals
    );

  return `
    <div class="bar-chart">
      ${
        rows.slice(1)
          .map((r,i)=>`
            <div>
              <span>
                ${esc(r[0])}
              </span>

              <i
                style="
                  --size:${
                    Math.max(
                      4,
                      vals[i]/max*100
                    )
                  }%
                "
              ></i>

              <b>
                ${esc(r[1])}
              </b>
            </div>
          `)
          .join('')
      }
    </div>
  `;
}

function linkUrl(x){
  const q=
    encodeURIComponent(
      x.query
    );

  if(x.channel==='jd'){
    return `https://search.jd.com/Search?keyword=${q}`;
  }

  if(x.channel==='taobao'){
    return `https://s.taobao.com/search?q=${q}`;
  }

  return `https://www.baidu.com/s?wd=${
    encodeURIComponent(
      x.query+' 官方网站'
    )
  }`;
}

function actionLinks(links=[]){
  if(!links.length){
    return '';
  }

  return `
    <div class="product-links">
      <h3>
        🛍️ 品牌与选购入口

        <small>
          价格和库存以平台实时页面为准
        </small>
      </h3>

      <div>
        ${
          links.map(x=>`
            <article>
              <span class="brand-mark">
                ${
                  esc(
                    x.label
                      .slice(0,2)
                      .toUpperCase()
                  )
                }
              </span>

              <p>
                <b>
                  ${esc(x.label)}
                </b>

                <small>
                  ${esc(x.query)}
                </small>
              </p>

              <a
                href="${linkUrl(x)}"
                target="_blank"
                rel="noopener noreferrer"
              >
                ${
                  x.channel==='jd'
                    ? '去京东看看'
                    : x.channel==='taobao'
                      ? '去淘宝看看'
                      : '查找品牌官网'
                } →
              </a>
            </article>
          `).join('')
        }
      </div>
    </div>
  `;
}

function mediaSource(m){
  let host='图片来源';

  try{
    host=new URL(m.sourceUrl).hostname;
  }catch{}

  const text=
    m.source||
    (
      m.sourceUrl
        ? host
        : '图片来源'
    );

  return m.sourceUrl
    ? `
      <a
        href="${esc(m.sourceUrl)}"
        target="_blank"
        rel="noopener noreferrer"
      >
        ${esc(text)}
      </a>
    `
    : `<span>${esc(text)}</span>`;
}

function normalizeProductText(value=''){
  return String(value)
    .toLowerCase()
    .replace(
      /[\s\-_·•（）()【】\[\]]+/g,
      ''
    );
}

function productLinksForMedia(m,links=[]){
  const rawEntity=String(m.entity||m.title||'').trim();
  const entity=normalizeProductText(rawEntity);
  if(!entity)return [];

  const matched=links
    .filter(x=>{
      const text=normalizeProductText(`${x.label||''} ${x.query||''}`);
      return text.includes(entity)||
        entity.includes(text)||
        (entity.length>=4&&text.includes(entity.slice(0,4)));
    })
    .slice(0,3);

  /*
   * 产品图卡自己保证至少有京东 / 淘宝两个安全搜索入口。
   * 这里只拼搜索页，不伪造商品详情 URL。
   */
  const channels=new Set(matched.map(x=>x.channel));
  for(const channel of ['jd','taobao']){
    if(!channels.has(channel)){
      matched.push({
        label:rawEntity,
        query:rawEntity,
        channel
      });
      channels.add(channel);
    }
  }

  return matched.slice(0,3);
}

function productMediaActions(
  m,
  links=[]
){
  const matched=
    productLinksForMedia(
      m,
      links
    );

  if(!matched.length){
    return '';
  }

  return `
    <div class="product-media-actions">
      ${
        matched
          .map(x=>`
            <a
              href="${linkUrl(x)}"
              target="_blank"
              rel="noopener noreferrer"
              data-channel="${esc(x.channel)}"
            >
              ${
                x.channel==='jd'
                  ? '去京东看看'
                  : x.channel==='taobao'
                    ? '去淘宝看看'
                    : '查找官网'
              }
              <span>→</span>
            </a>
          `)
          .join('')
      }
    </div>
  `;
}

function mediaCard(
  m,
  product=false,
  links=[],
  lead=false
){
  if(product){
    const hasImage=typeof m.url==='string'&&m.url.trim();

    return `
      <article class="product-media-card ${lead?'product-media-lead':''}" data-product-entity="${esc(m.entity||m.title)}">
        <div class="product-media-visual">
          <span class="product-media-badge">
            ${lead?'主推 · ':''}${hasImage?'产品参考图':'图片待核实'}
          </span>

          ${
            hasImage
              ? `
                <img
                  src="${esc(m.url)}"
                  alt="${esc(
                    m.title||
                    m.entity||
                    '产品图片'
                  )}"
                  loading="lazy"
                  referrerpolicy="no-referrer"
                  data-product-image="1"
                >
              `
              : `
                <div
                  class="product-media-placeholder"
                  data-product-placeholder="1"
                  style="text-align:center;padding:28px 18px;line-height:1.7;"
                >
                  <strong style="display:block;font-size:15px;">
                    暂无可信产品图
                  </strong>
                  <small style="display:block;opacity:.62;margin-top:6px;">
                    图片正在等待补充，品牌及型号需要对应
                  </small>
                  <button class="product-retry" type="button" data-product-retry>重新搜索图片</button>
                </div>
              `
          }
        </div>

        <div class="product-media-copy">
          <small class="product-media-entity">
            ${esc(m.entity||'候选产品')}
          </small>

          <h3>
            ${esc(m.title||m.entity||'候选产品')}
          </h3>

          ${
            m.caption
              ? `<p>${esc(m.caption)}</p>`
              : ''
          }

          ${lead?`<dl class="product-details">${mainProductDetails(m).map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`:''}
          ${productMediaActions(m,links)}

          <div class="product-media-source">
            <span>图片来源</span>
            ${
              hasImage
                ? mediaSource(m)
                : '<span>暂未取得可语义验证的产品主图</span>'
            }
          </div>


        </div>
      </article>
    `;
  }

  return `
    <figure class="media-card">
      <img
        src="${esc(m.url)}"
        alt="${esc(m.title||m.entity||'参考图片')}"
        loading="lazy"
        referrerpolicy="no-referrer"
      >

      <figcaption>
        ${m.entity?`<small>${esc(m.entity)}</small>`:''}
        <b>${esc(m.title||'参考图片')}</b>
        ${m.caption?`<p>${esc(m.caption)}</p>`:''}
        <em>来源：${mediaSource(m)}</em>
      </figcaption>
    </figure>
  `;
}

function mediaBlock(s){
  if(s.type==='space_simulator')return simulatorMarkup(s);
  const media=
    Array.isArray(s.media)
      ? s.media
      : [];

  if(!media.length){
    return `
      <div
        class="media-empty ${
          s.type==='product_image'
            ? 'product-media-empty'
            : ''
        }"
      >
        ${
          s.type==='product_image'
            ? '暂未获取到可验证的产品图片，参数、对比与购买入口仍可正常使用。'
            : '没有可验证图片 URL，因此不展示图片。'
        }
      </div>
    `;
  }

  if(s.type==='image_gallery'){
    return `
      <div class="media-gallery">
        ${
          media
            .map(m=>mediaCard(m))
            .join('')
        }
      </div>
    `;
  }

  if(s.type==='product_image'){
    return `
      <div class="product-media-grid">
        ${
          media
            .map((m,i)=>
              mediaCard(
                m,
                true,
                s.links||[],
                i===0
              )
            )
            .join('')
        }
      </div>
    `;
  }

  return `
    <div class="media-single">
      ${
        media
          .map(m=>mediaCard(m))
          .join('')
      }
    </div>
  `;
}

function isMediaSection(s){
  return [
    'image',
    'image_gallery',
    'product_image',
    'space_simulator'
  ].includes(s?.type);
}

function sectionActionLinks(s){
  if(
    s?.type==='product_image'&&
    Array.isArray(s.media)&&
    s.media.length
  ){
    return '';
  }

  return actionLinks(s?.links||[]);
}

function section(s,n){
  let c='';

  if(
    ['steps','timeline']
      .includes(s.type)
  ){
    c=`
      <ol class="steps ${s.type}">
        ${
          s.items
            .map((x,i)=>`
              <li>
                <span>
                  ${
                    String(i+1)
                      .padStart(2,'0')
                  }
                </span>

                ${esc(x)}
              </li>
            `)
            .join('')
        }
      </ol>
    `;
  }

  else if(
    s.type==='cards'
  ){
    c=`
      <div class="cards">
        ${
          s.items
            .map((x,i)=>`
              <article>
                <span>
                  ${
                    [
                      '💡',
                      '🎯',
                      '✨',
                      '📌'
                    ][i%4]
                  }
                </span>

                ${esc(x)}
              </article>
            `)
            .join('')
        }
      </div>
    `;
  }

  else if(
    s.type==='table'
  ){
    c=table(s.rows);
  }

  else if(
    s.type==='comparison'
  ){
    c=table(
      s.rows,
      true
    );
  }

  else if(
    s.type==='barChart'
  ){
    c=chart(s.rows);
  }

  else if(
    [
      'image',
      'image_gallery',
      'product_image',
      'space_simulator'
    ].includes(s.type)
  ){
    c=mediaBlock(s);
  }

  else if(
    s.type==='calculator'
  ){
    c=calculator(s,n);
  }

  else if(
    s.type==='checklist'
  ){
    c=`
      <div class="checklist">
        ${
          s.items
            .map((x,j)=>`
              <label>
                <input
                  type="checkbox"
                  data-check="${n}-${j}"
                  ${
                    checks.has(n+'-'+j)
                      ? 'checked'
                      : ''
                  }
                >

                <span>
                  ${esc(x)}
                </span>
              </label>
            `)
            .join('')
        }
      </div>
    `;
  }

  else{
    c=`
      <ul class="narrative-list">
        ${
          s.items
            .map(
              x=>`<li>${esc(x)}</li>`
            )
            .join('')
        }
      </ul>
    `;
  }

  return `
    <section
      class="module type-${s.type}"
      id="module-${n}"
    >
      <div class="module-heading">
        <span>
          ${
            String(n+1)
              .padStart(2,'0')
          }
        </span>

        <h2>
          ${esc(s.heading)}
        </h2>
      </div>

      <p class="module-intro">
        ${esc(s.intro)}
      </p>

      ${c}

      ${sectionActionLinks(s)}

      ${factNote(s.factIds)}
    </section>
  `;
}

function renderToolbar(label){
  return `
    <header class="result-toolbar">
      <button
        id="back"
        class="back"
      >
        ← 七种形态
      </button>

      <span>
        ${esc(label)}
      </span>

      <div class="result-toolbar-actions">
        <button
          id="save-page"
          class="toolbar-save"
          ${historyEnabled?'':'hidden'}
        >
          历史记录
        </button>

        <button
          id="fresh"
          class="back"
        >
          新建 Query ＋
        </button>
      </div>
    </header>
  `;
}

function closingTips(page){
  const last=
    page.sections
      .slice(-1)[0];

  const tips=
    (last?.items||[])
      .slice(0,3);

  return tips.length
    ? tips
    : [page.summary];
}

function renderClosing(
  page,
  className='closing'
){
  return `
    <section class="${className}">
      <h2>
        🤔 还在纠结？看这里
      </h2>

      <div>
        ${
          closingTips(page)
            .map((x,i)=>`
              <article>
                <span>
                  ${
                    [
                      '🌡️',
                      '🎒',
                      '💡'
                    ][i%3]
                  }
                </span>

                ${esc(clip(x,70))}
              </article>
            `)
            .join('')
        }
      </div>

      <p>
        这份内容由 AI 根据你的 Query
        实时生成。重要事实与价格请在行动前再次核实。
      </p>
    </section>
  `;
}

/* =========================================================
   01 HAND
========================================================= */

function renderHand(
  page,
  plan
){
  const chips=
    plan.constraints
      .slice(0,6)
      .map(
        x=>`<i>${esc(x)}</i>`
      )
      .join('');

  const nav=
    page.sections
      .map((s,i)=>`
        <a href="#module-${i}">
          ${
            String(i+1)
              .padStart(2,'0')
          }

          ${esc(s.heading)}
        </a>
      `)
      .join('');

  return `
    ${renderToolbar('手账决策本')}

    <main class="hand-page">

      <div class="hand-tape"></div>

      <header class="hand-cover">
        <p>
          ✦ MY DECISION NOTE · JUST FOR YOU
        </p>

        <h1>
          ${esc(page.title)}
        </h1>

        <h3>
          ${esc(page.subtitle)}
        </h3>
      </header>

      <section class="hand-question">
        <span>
          📝
        </span>

        <div>
          <small>
            我想解决的问题
          </small>

          <p>
            ${esc(query)}
          </p>
        </div>
      </section>

      <div class="hand-chips">
        ${chips}
      </div>

      <section class="hand-summary">
        <span>
          💡
        </span>

        <div>
          <small>
            先说结论
          </small>

          <strong>
            ${esc(page.summary)}
          </strong>
        </div>
      </section>

      <nav class="hand-nav">
        ${nav}
      </nav>

      <div class="hand-modules">
        ${
          page.sections
            .map(section)
            .join('')
        }
      </div>

      ${
        renderClosing(
          page,
          'hand-closing'
        )
      }

    </main>
  `;
}

/* =========================================================
   02 TERMINAL
========================================================= */

function terminalItems(s,n){
  if(
    isMediaSection(s)
  ){
    return mediaBlock(s);
  }

  if(
    ['table','comparison']
      .includes(s.type)
  ){
    return table(
      s.rows,
      s.type==='comparison'
    );
  }

  if(
    s.type==='barChart'
  ){
    return chart(s.rows);
  }

  if(
    s.type==='calculator'
  ){
    return calculator(s,n);
  }

  if(
    s.type==='checklist'
  ){
    return `
      <div class="terminal-checklist">
        ${
          s.items
            .map((x,j)=>`
              <label>
                <input
                  type="checkbox"
                  data-check="${n}-${j}"
                  ${
                    checks.has(n+'-'+j)
                      ? 'checked'
                      : ''
                  }
                >

                <code>
                  [
                  ${
                    checks.has(n+'-'+j)
                      ? 'x'
                      : ' '
                  }
                  ]
                </code>

                <span>
                  ${esc(x)}
                </span>
              </label>
            `)
            .join('')
        }
      </div>
    `;
  }

  if(
    s.type==='cards'
  ){
    return `
      <div class="terminal-cards">
        ${
          s.items
            .map((x,i)=>`
              <article>
                <small>
                  CARD_${
                    String(i+1)
                      .padStart(2,'0')
                  }
                </small>

                <p>
                  ${esc(x)}
                </p>
              </article>
            `)
            .join('')
        }
      </div>
    `;
  }

  return `
    <div class="terminal-lines">
      ${
        s.items
          .map((x,i)=>`
            <div>
              <span>
                ${
                  String(i+1)
                    .padStart(2,'0')
                }
              </span>

              <p>
                ${esc(x)}
              </p>

              <i>
                OK
              </i>
            </div>
          `)
          .join('')
      }
    </div>
  `;
}

function renderTerminalSection(s,n){
  return `
    <section
      class="terminal-block"
      id="module-${n}"
    >
      <header>
        <span>
          [
          ${
            String(n+1)
              .padStart(2,'0')
          }
          ]
        </span>

        <h2>
          ${esc(s.heading)}
        </h2>

        <i>
          READY
        </i>
      </header>

      <p class="terminal-intro">
        &gt; ${esc(s.intro)}
      </p>

      ${terminalItems(s,n)}

      ${sectionActionLinks(s)}

      ${factNote(s.factIds)}
    </section>
  `;
}

function renderTerminal(
  page,
  plan
){
  const constraints=
    plan.constraints
      .map((x,i)=>`
        <div class="terminal-row">
          <span>
            INPUT_${
              String(i+1)
                .padStart(2,'0')
            }
          </span>

          <b>
            ${esc(x)}
          </b>

          <i>
            OK
          </i>
        </div>
      `)
      .join('');

  return `
    ${renderToolbar('双区分析台')}

    <main class="terminal-page">

      <header class="terminal-header">

        <div class="terminal-statusbar">
          <span>
            LIQUID_AI /
            DECISION_ENGINE_V2.0
          </span>

          <i>
            ● SYSTEM ONLINE
          </i>
        </div>

        <div class="terminal-title">
          <small>
            &gt; ANALYZE_TASK
          </small>

          <h1>
            ${esc(page.title)}
          </h1>

          <p>
            ${esc(page.subtitle)}
          </p>
        </div>

      </header>

      <div class="terminal-grid">

        <aside class="terminal-sidebar">

          <div class="terminal-panel-title">
            &gt; USER_REQUIREMENTS
          </div>

          ${constraints}

          <div class="terminal-side-stat">
            <small>
              CONSTRAINTS
            </small>

            <strong>
              ${
                String(
                  plan.constraints.length
                ).padStart(2,'0')
              }
            </strong>
          </div>

          <div class="terminal-side-stat">
            <small>
              MODULES
            </small>

            <strong>
              ${
                String(
                  page.sections.length
                ).padStart(2,'0')
              }
            </strong>
          </div>

          <div class="terminal-side-ready">
            <span>
              STATUS
            </span>

            <b>
              READY
            </b>
          </div>

        </aside>

        <div class="terminal-main">

          <section class="terminal-final">
            <small>
              &gt; FINAL_RESULT
            </small>

            <strong>
              ${esc(page.summary)}
            </strong>

            <div>
              CONFIDENCE
              <i></i>
              RESULT_READY
            </div>
          </section>

          <div class="terminal-sections">
            ${
              page.sections
                .map(renderTerminalSection)
                .join('')
            }
          </div>

        </div>

      </div>

      <footer class="terminal-footer">
        <span>
          END_OF_ANALYSIS
        </span>

        <i>
          _
        </i>
      </footer>

    </main>
  `;
}

/* =========================================================
   03 MAGAZINE
========================================================= */

function magazineContent(s,n){
  if(
    isMediaSection(s)
  ){
    return mediaBlock(s);
  }

  if(
    ['comparison','table']
      .includes(s.type)
  ){
    return table(
      s.rows,
      s.type==='comparison'
    );
  }

  if(
    s.type==='barChart'
  ){
    return chart(s.rows);
  }

  if(
    s.type==='calculator'
  ){
    return calculator(s,n);
  }

  if(
    s.type==='checklist'
  ){
    return `
      <div class="magazine-checklist">
        ${
          s.items
            .map((x,j)=>`
              <label>
                <input
                  type="checkbox"
                  data-check="${n}-${j}"
                  ${
                    checks.has(n+'-'+j)
                      ? 'checked'
                      : ''
                  }
                >

                <span>
                  ${esc(x)}
                </span>
              </label>
            `)
            .join('')
        }
      </div>
    `;
  }

  if(
    s.type==='cards'
  ){
    return `
      <div class="magazine-cards">
        ${
          s.items
            .map((x,i)=>`
              <article>
                <small>
                  0${i+1}
                </small>

                <p>
                  ${esc(x)}
                </p>
              </article>
            `)
            .join('')
        }
      </div>
    `;
  }

  if(
    ['steps','timeline']
      .includes(s.type)
  ){
    return `
      <ol class="magazine-steps">
        ${
          s.items
            .map((x,i)=>`
              <li>
                <span>
                  ${
                    String(i+1)
                      .padStart(2,'0')
                  }
                </span>

                <p>
                  ${esc(x)}
                </p>
              </li>
            `)
            .join('')
        }
      </ol>
    `;
  }

  return `
    <div class="magazine-copy">
      ${
        s.items
          .map(
            x=>`<p>${esc(x)}</p>`
          )
          .join('')
      }
    </div>
  `;
}

function renderMagazineStory(s,n){
  return `
    <article
      class="magazine-story"
      id="module-${n}"
    >
      <span class="magazine-index">
        ${
          String(n+1)
            .padStart(2,'0')
        }
      </span>

      <small class="magazine-label">
        FEATURE /
        ${esc(s.type.toUpperCase())}
      </small>

      <h2>
        ${esc(s.heading)}
      </h2>

      <p class="magazine-intro">
        ${esc(s.intro)}
      </p>

      ${magazineContent(s,n)}

      ${sectionActionLinks(s)}

      ${factNote(s.factIds)}
    </article>
  `;
}

function renderMagazine(
  page,
  plan
){
  const first=
    page.sections[0];

  const rest=
    page.sections.slice(1);

  const constraints=
    plan.constraints
      .slice(0,6)
      .map(
        x=>`<span>${esc(x)}</span>`
      )
      .join('');

  return `
    ${renderToolbar('专题编辑部')}

    <main class="magazine-page">

      <header class="magazine-cover">

        <div class="magazine-kicker">
          <b>
            LIQUID INTELLIGENCE
          </b>

          <span>
            ISSUE 01 ·
            ${new Date().getFullYear()}
          </span>
        </div>

        <div class="magazine-title-grid">

          <div>
            <small>
              THE DECISION ISSUE
            </small>

            <h1>
              ${esc(page.title)}
            </h1>
          </div>

          <p>
            ${esc(page.subtitle)}
          </p>

        </div>

        <div class="magazine-query">
          <small>
            ORIGINAL QUERY
          </small>

          <p>
            ${esc(query)}
          </p>
        </div>

      </header>

      <section class="magazine-constraints">
        ${constraints}
      </section>

      <section class="magazine-lead">

        <div>
          <small>
            EDITOR'S PICK
          </small>

          <span>
            结论
          </span>
        </div>

        <blockquote>
          ${esc(page.summary)}
        </blockquote>

      </section>

      ${
        first
          ? `
            <section
              class="magazine-feature"
              id="module-0"
            >
              <div class="magazine-big-number">
                01
              </div>

              <article>
                <small>
                  COVER STORY
                </small>

                <h2>
                  ${esc(first.heading)}
                </h2>

                <p class="magazine-feature-intro">
                  ${esc(first.intro)}
                </p>

                ${magazineContent(first,0)}

                ${sectionActionLinks(first)}

                ${factNote(first.factIds)}
              </article>
            </section>
          `
          : ''
      }

      <div class="magazine-divider">
        <span>
          INSIDE THIS ISSUE
        </span>
      </div>

      <div class="magazine-columns">
        ${
          rest
            .map(
              (s,i)=>
                renderMagazineStory(
                  s,
                  i+1
                )
            )
            .join('')
        }
      </div>

      ${
        renderClosing(
          page,
          'magazine-closing'
        )
      }

    </main>
  `;
}

/* =========================================================
   04 ICE
========================================================= */

function iceSection(s,n){
  const compact=
    s.items.slice(0,4);

  let body='';

  if(
    isMediaSection(s)
  ){
    body=mediaBlock(s);
  }

  else if(
    ['table','comparison']
      .includes(s.type)
  ){
    body=table(
      s.rows,
      s.type==='comparison'
    );
  }

  else if(
    s.type==='barChart'
  ){
    body=chart(s.rows);
  }

  else if(
    s.type==='calculator'
  ){
    body=calculator(s,n);
  }

  else if(
    s.type==='checklist'
  ){
    body=`
      <div class="ice-checklist">
        ${
          compact
            .map((x,j)=>`
              <label>
                <input
                  type="checkbox"
                  data-check="${n}-${j}"
                  ${
                    checks.has(n+'-'+j)
                      ? 'checked'
                      : ''
                  }
                >

                <span>
                  ${esc(x)}
                </span>
              </label>
            `)
            .join('')
        }
      </div>
    `;
  }

  else{
    body=`
      <div class="ice-points">
        ${
          compact
            .map((x,i)=>`
              <div>
                <b>
                  ${
                    String(i+1)
                      .padStart(2,'0')
                  }
                </b>

                <span>
                  ${esc(x)}
                </span>
              </div>
            `)
            .join('')
        }
      </div>
    `;
  }

  return `
    <section
      class="ice-section"
      id="module-${n}"
    >
      <div class="ice-section-head">
        <span>
          ${
            String(n+1)
              .padStart(2,'0')
          }
        </span>

        <h2>
          ${esc(s.heading)}
        </h2>
      </div>

      <p>
        ${esc(s.intro)}
      </p>

      ${body}

      ${sectionActionLinks(s)}

      ${factNote(s.factIds)}
    </section>
  `;
}

function renderIce(
  page,
  plan
){
  const facts=
    (plan.sharedFacts||[])
      .slice(0,3);

  const metrics=[
    [
      '约束',
      String(
        plan.constraints.length
      ).padStart(2,'0')
    ],
    [
      '模块',
      String(
        page.sections.length
      ).padStart(2,'0')
    ],
    [
      '事实',
      String(
        (plan.sharedFacts||[]).length
      ).padStart(2,'0')
    ]
  ];

  return `
    ${renderToolbar('ICE. 速览报')}

    <main class="ice-page">

      <header class="ice-topline">
        <b>
          ICE.
        </b>

        <span>
          INTELLIGENT CONTENT
          EXECUTIVE BRIEF
        </span>

        <i>
          NO. 01
        </i>
      </header>

      <section class="ice-hero">

        <div>
          <small>
            THE ANSWER / 结论先行
          </small>

          <h1>
            ${esc(page.title)}
          </h1>

          <p>
            ${esc(page.subtitle)}
          </p>
        </div>

        <aside>
          ${
            metrics
              .map(([k,v])=>`
                <div>
                  <strong>
                    ${v}
                  </strong>

                  <span>
                    ${k}
                  </span>
                </div>
              `)
              .join('')
          }
        </aside>

      </section>

      <section class="ice-verdict">
        <span>
          RECOMMENDATION
        </span>

        <strong>
          ${esc(page.summary)}
        </strong>
      </section>

      <section class="ice-constraints">
        <small>
          HARD CONSTRAINTS
        </small>

        <div>
          ${
            plan.constraints
              .slice(0,8)
              .map(
                x=>`<span>${esc(x)}</span>`
              )
              .join('')
          }
        </div>
      </section>

      ${
        facts.length
          ? `
            <section class="ice-facts">
              <small>
                FACT CHECK
              </small>

              <div>
                ${
                  facts
                    .map(f=>`
                      <article>
                        <b>
                          ${esc(factStatus(f))}
                        </b>

                        <p>
                          ${esc(f.statement)}
                        </p>
                      </article>
                    `)
                    .join('')
                }
              </div>
            </section>
          `
          : ''
      }

      <div class="ice-sections">
        ${
          page.sections
            .map(iceSection)
            .join('')
        }
      </div>

      <footer class="ice-footer">
        BRIEF END ·
        重要事实与价格请在行动前再次核实
      </footer>

    </main>
  `;
}

/* =========================================================
   05 MINIMAL
========================================================= */

function minimalContent(s,n){
  if(
    isMediaSection(s)
  ){
    return mediaBlock(s);
  }

  if(
    ['table','comparison']
      .includes(s.type)
  ){
    return table(
      s.rows,
      s.type==='comparison'
    );
  }

  if(
    s.type==='barChart'
  ){
    return chart(s.rows);
  }

  if(
    s.type==='calculator'
  ){
    return calculator(s,n);
  }

  if(
    s.type==='checklist'
  ){
    return `
      <div class="minimal-checklist">
        ${
          s.items
            .map((x,j)=>`
              <label>
                <input
                  type="checkbox"
                  data-check="${n}-${j}"
                  ${
                    checks.has(n+'-'+j)
                      ? 'checked'
                      : ''
                  }
                >

                <span>
                  ${esc(x)}
                </span>
              </label>
            `)
            .join('')
        }
      </div>
    `;
  }

  return `
    <div class="minimal-copy">
      ${
        s.items
          .map(
            x=>`<p>${esc(x)}</p>`
          )
          .join('')
      }
    </div>
  `;
}

function renderMinimal(
  page,
  plan
){
  return `
    ${renderToolbar('留白阅读页')}

    <main class="minimal-page">

      <header class="minimal-cover">
        <small>
          LIQUID / FOCUS
        </small>

        <h1>
          ${esc(page.title)}
        </h1>

        <p>
          ${esc(page.subtitle)}
        </p>
      </header>

      <section class="minimal-query">
        <span>
          问题
        </span>

        <p>
          ${esc(query)}
        </p>
      </section>

      <blockquote class="minimal-summary">
        ${esc(page.summary)}
      </blockquote>

      <nav class="minimal-nav">
        ${
          page.sections
            .map((s,i)=>`
              <a href="#module-${i}">
                <span>
                  ${
                    String(i+1)
                      .padStart(2,'0')
                  }
                </span>

                ${esc(s.heading)}
              </a>
            `)
            .join('')
        }
      </nav>

      <article class="minimal-essay">

        ${
          page.sections
            .map((s,n)=>`
              <section
                class="minimal-section"
                id="module-${n}"
              >
                <small>
                  ${
                    String(n+1)
                      .padStart(2,'0')
                  }
                  /
                  ${esc(s.type.toUpperCase())}
                </small>

                <h2>
                  ${esc(s.heading)}
                </h2>

                <p class="minimal-intro">
                  ${esc(s.intro)}
                </p>

                ${minimalContent(s,n)}

                ${sectionActionLinks(s)}

                ${factNote(s.factIds)}
              </section>
            `)
            .join('')
        }

      </article>

      <footer class="minimal-footer">
        <span>
          NOTES
        </span>

        <p>
          ${esc(plan.constraints.join(' · '))}
        </p>

        <small>
          重要事实与价格请在行动前再次核实。
        </small>
      </footer>

    </main>
  `;
}

/* =========================================================
   06 APP
========================================================= */

function appSectionBody(s,n){
  if(
    isMediaSection(s)
  ){
    return mediaBlock(s);
  }

  if(
    ['table','comparison']
      .includes(s.type)
  ){
    return table(
      s.rows,
      s.type==='comparison'
    );
  }

  if(
    s.type==='barChart'
  ){
    return chart(s.rows);
  }

  if(
    s.type==='calculator'
  ){
    return calculator(s,n);
  }

  if(
    s.type==='checklist'
  ){
    return `
      <div class="app-checklist">
        ${
          s.items
            .map((x,j)=>`
              <label>
                <input
                  type="checkbox"
                  data-check="${n}-${j}"
                  ${
                    checks.has(n+'-'+j)
                      ? 'checked'
                      : ''
                  }
                >

                <span>
                  ${esc(x)}
                </span>

                <i>
                  ${
                    checks.has(n+'-'+j)
                      ? 'DONE'
                      : 'TODO'
                  }
                </i>
              </label>
            `)
            .join('')
        }
      </div>
    `;
  }

  if(
    s.type==='cards'
  ){
    return `
      <div class="app-cards">
        ${
          s.items
            .map((x,i)=>`
              <article>
                <span>
                  ${
                    [
                      '✓',
                      '→',
                      '★',
                      '!'
                    ][i%4]
                  }
                </span>

                <p>
                  ${esc(x)}
                </p>
              </article>
            `)
            .join('')
        }
      </div>
    `;
  }

  return `
    <ul class="app-list">
      ${
        s.items
          .map(x=>`
            <li>
              <span>
                •
              </span>

              ${esc(x)}
            </li>
          `)
          .join('')
      }
    </ul>
  `;
}

function renderApp(
  page,
  plan
){
  const total=
    page.sections.length;

  const done=
    Math.max(
      1,
      Math.round(total*.55)
    );

  const progress=
    Math.round(
      done/total*100
    );

  return `
    ${renderToolbar('任务工作台')}

    <main class="app-shell">

      <aside class="app-sidebar">

        <div class="app-logo">
          <span>
            LIQUID
          </span>

          <b>
            Workspace
          </b>
        </div>

        <div class="app-progress">
          <small>
            任务进度
          </small>

          <strong>
            ${progress}%
          </strong>

          <i>
            <b
              style="width:${progress}%"
            ></b>
          </i>
        </div>

        <nav>
          ${
            page.sections
              .map((s,i)=>`
                <a href="#module-${i}">
                  <span>
                    ${
                      String(i+1)
                        .padStart(2,'0')
                    }
                  </span>

                  ${esc(s.heading)}
                </a>
              `)
              .join('')
          }
        </nav>

        <div class="app-sidebar-note">
          <small>
            原始需求
          </small>

          <p>
            ${esc(clip(query,160))}
          </p>
        </div>

      </aside>

      <section class="app-main">

        <header class="app-header">

          <div>
            <small>
              DECISION WORKSPACE
            </small>

            <h1>
              ${esc(page.title)}
            </h1>

            <p>
              ${esc(page.subtitle)}
            </p>
          </div>

          <button type="button">
            ● READY
          </button>

        </header>

        <section class="app-overview">

          <div class="app-recommend">
            <small>
              核心结论
            </small>

            <strong>
              ${esc(page.summary)}
            </strong>
          </div>

          <div class="app-kpis">

            <article>
              <b>
                ${plan.constraints.length}
              </b>

              <span>
                约束
              </span>
            </article>

            <article>
              <b>
                ${page.sections.length}
              </b>

              <span>
                任务块
              </span>
            </article>

            <article>
              <b>
                ${(plan.sharedFacts||[]).length}
              </b>

              <span>
                事实
              </span>
            </article>

          </div>

        </section>

        <section class="app-constraints">
          <h3>
            当前条件
          </h3>

          <div>
            ${
              plan.constraints
                .slice(0,8)
                .map(
                  x=>`<span>${esc(x)}</span>`
                )
                .join('')
            }
          </div>
        </section>

        <div class="app-workspace">

          ${
            page.sections
              .map((s,n)=>`
                <section
                  class="app-panel"
                  id="module-${n}"
                >
                  <header>
                    <div>
                      <small>
                        STEP ${
                          String(n+1)
                            .padStart(2,'0')
                        }
                      </small>

                      <h2>
                        ${esc(s.heading)}
                      </h2>
                    </div>

                    <span>
                      ${esc(s.type)}
                    </span>
                  </header>

                  <p class="app-panel-intro">
                    ${esc(s.intro)}
                  </p>

                  ${appSectionBody(s,n)}

                  ${sectionActionLinks(s)}

                  ${factNote(s.factIds)}
                </section>
              `)
              .join('')
          }

        </div>

      </section>

    </main>
  `;
}

/* =========================================================
   07 NEON
========================================================= */

function neonSection(s,n){
  let body='';

  if(
    isMediaSection(s)
  ){
    body=mediaBlock(s);
  }

  else if(
    ['table','comparison']
      .includes(s.type)
  ){
    body=table(
      s.rows,
      s.type==='comparison'
    );
  }

  else if(
    s.type==='barChart'
  ){
    body=chart(s.rows);
  }

  else if(
    s.type==='calculator'
  ){
    body=calculator(s,n);
  }

  else if(
    s.type==='checklist'
  ){
    body=`
      <div class="neon-checklist">
        ${
          s.items
            .map((x,j)=>`
              <label>
                <input
                  type="checkbox"
                  data-check="${n}-${j}"
                  ${
                    checks.has(n+'-'+j)
                      ? 'checked'
                      : ''
                  }
                >

                <span>
                  ${esc(x)}
                </span>
              </label>
            `)
            .join('')
        }
      </div>
    `;
  }

  else{
    body=`
      <div class="neon-points">
        ${
          s.items
            .slice(0,6)
            .map((x,i)=>`
              <article>
                <b>
                  ${
                    String(i+1)
                      .padStart(2,'0')
                  }
                </b>

                <p>
                  ${esc(x)}
                </p>
              </article>
            `)
            .join('')
        }
      </div>
    `;
  }

  return `
    <section
      class="neon-panel"
      id="module-${n}"
    >
      <header>
        <span>
          MODULE_${
            String(n+1)
              .padStart(2,'0')
          }
        </span>

        <h2>
          ${esc(s.heading)}
        </h2>

        <i>
          LIVE
        </i>
      </header>

      <p>
        ${esc(s.intro)}
      </p>

      ${body}

      ${sectionActionLinks(s)}

      ${factNote(s.factIds)}
    </section>
  `;
}

function renderNeon(
  page,
  plan
){
  const status=
    (plan.sharedFacts||[])
      .reduce((a,f)=>{
        a[f.status]=
          (a[f.status]||0)+1;

        return a;
      },{});

  const score=
    Math.min(
      99,
      70+
      Math.min(
        20,
        plan.constraints.length*3
      )+
      Math.min(
        9,
        page.sections.length
      )
    );

  return `
    ${renderToolbar('数据驾驶舱')}

    <main class="neon-page">

      <header class="neon-header">

        <div>
          <span>
            LIQUID // COMMAND CENTER
          </span>

          <i>
            ● LIVE
          </i>
        </div>

        <h1>
          ${esc(page.title)}
        </h1>

        <p>
          ${esc(page.subtitle)}
        </p>

      </header>

      <section class="neon-kpis">

        <article class="neon-score">
          <small>
            DECISION SCORE
          </small>

          <strong>
            ${score}
          </strong>

          <span>
            / 100
          </span>
        </article>

        <article>
          <small>
            CONSTRAINTS
          </small>

          <strong>
            ${
              String(
                plan.constraints.length
              ).padStart(2,'0')
            }
          </strong>

          <span>
            LOCKED
          </span>
        </article>

        <article>
          <small>
            VERIFIED
          </small>

          <strong>
            ${
              String(
                status.verified||0
              ).padStart(2,'0')
            }
          </strong>

          <span>
            FACTS
          </span>
        </article>

        <article>
          <small>
            UNVERIFIED
          </small>

          <strong>
            ${
              String(
                status.unverified||0
              ).padStart(2,'0')
            }
          </strong>

          <span>
            CHECK
          </span>
        </article>

      </section>

      <section class="neon-command">

        <div>
          <small>
            PRIMARY OUTPUT
          </small>

          <strong>
            ${esc(page.summary)}
          </strong>
        </div>

        <aside>
          ${
            plan.constraints
              .slice(0,5)
              .map((x,i)=>`
                <span>
                  <b>
                    0${i+1}
                  </b>

                  ${esc(x)}
                </span>
              `)
              .join('')
          }
        </aside>

      </section>

      <div class="neon-grid">
        ${
          page.sections
            .map(neonSection)
            .join('')
        }
      </div>

      <footer class="neon-footer">
        <span>
          DATA STREAM COMPLETE
        </span>

        <i>
          重要事实与价格请在行动前再次核实
        </i>
      </footer>

    </main>
  `;
}

/* =========================================================
   Calculator / Events
========================================================= */

function updateCalc(){
  document
    .querySelectorAll(
      '.calculator'
    )
    .forEach(box=>{
      const v=
        [
          ...box.querySelectorAll(
            'input'
          )
        ]
        .map(
          x=>Number(x.value)
        );

      const total=
        box.dataset.formula==='product'
          ? v.reduce(
              (a,b)=>a*b,
              1
            )
          : v.reduce(
              (a,b)=>a+b,
              0
            );

      box.querySelector(
        '.calc-result'
      ).textContent=
        `${
          box.dataset.label||
          '计算结果'
        }：${
          Number(
            total.toFixed(2)
          )
        }`;
    });
}

const imageRepairAttempts=new WeakMap();

function missingProductMedia(target){
  return (target?.sections||[]).filter(section=>section.type==='product_image').flatMap(section=>(section.media||[]).map((media,i)=>({section,media,lead:i===0}))).filter(entry=>!entry.media.url);
}

function replaceProductCard(entity,entry){
  const card=[...document.querySelectorAll('[data-product-entity]')].find(node=>node.dataset.productEntity===entity);
  if(!card)return;
  card.outerHTML=mediaCard(entry.media,true,entry.section.links||[],entry.lead);
  const updated=[...document.querySelectorAll('[data-product-entity]')].find(node=>node.dataset.productEntity===entity);
  if(updated)bindProductCard(updated);
  for(const cell of document.querySelectorAll('.table-scroll th,.table-scroll td')){
    const text=cell.textContent.trim();
    if(productLabelKey(text)!==productLabelKey(entity)||cell.querySelector('.comparison-thumb'))continue;
    const thumbnail=document.createElement('img');
    thumbnail.className='comparison-thumb';thumbnail.src=entry.media.url;thumbnail.alt=entity;thumbnail.loading='lazy';thumbnail.referrerPolicy='no-referrer';
    thumbnail.addEventListener('error',()=>thumbnail.remove(),{once:true});cell.prepend(thumbnail);
  }
}

async function repairProductImage(target,entity,force=false){
  if(!target||!entity)return;
  const sessionId=plan?.sessionId;
  const entry=missingProductMedia(target).find(item=>(item.media.entity||item.media.title)===entity);
  if(!entry)return;
  let attempts=imageRepairAttempts.get(target);
  if(!attempts){attempts=new Map();imageRepairAttempts.set(target,attempts);}
  if(attempts.get(entity)==='pending'||(!force&&attempts.has(entity)))return;
  attempts.set(entity,'pending');
  const showState=(message,busy)=>{
    if(plan?.sessionId!==sessionId)return;
    for(const card of document.querySelectorAll('[data-product-entity]'))if(card.dataset.productEntity===entity){
      const button=card.querySelector('[data-product-retry]');
      if(button){button.textContent=message;button.disabled=busy;}
    }
  };
  showState('正在联网查找…',true);
  try{
    const response=await fetch('/api/product-image',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({entity,sessionId}),signal:AbortSignal.timeout(65000)});
    const result=await response.json();
    if(!response.ok||!result.url){showState('未找到可信图 · 重试',false);return;}
    const update=media=>Object.assign(media,{url:result.url,source:result.source,sourceUrl:result.sourceUrl,imageVerification:result.imageVerification});
    update(entry.media);
    if(plan?.sessionId===sessionId){
      let displayed=entry;
      // Keep the same answer's other cached layouts in sync, including restored history.
      for(const cached of pages.values())for(const item of missingProductMedia(cached))if((item.media.entity||item.media.title)===entity){
        update(item.media);
        if(cached===page)displayed=item;
      }
      if(!$('#result').classList.contains('hidden'))replaceProductCard(entity,displayed);
      save();
    }
  }catch{showState('图片搜索失败 · 重试',false);}
  finally{attempts.set(entity,'done');}
}

function bindProductCard(card){
  const entity=card.dataset.productEntity;
  const button=card.querySelector('[data-product-retry]');
  if(button)button.onclick=()=>repairProductImage(page,entity,true);
  const img=card.querySelector('[data-product-image]');
  if(!img)return;
  img.addEventListener('error',()=>{
    const target=page;
    const section=target?.sections?.find(s=>s.type==='product_image'&&(s.media||[]).some(m=>(m.entity||m.title)===entity));
    const media=section?.media?.find(m=>(m.entity||m.title)===entity);
    if(!media)return;
    media.url='';media.source='';media.sourceUrl='';
    card.outerHTML=mediaCard(media,true,section.links||[],section.media[0]===media);
    const replacement=[...document.querySelectorAll('[data-product-entity]')].find(node=>node.dataset.productEntity===entity);
    if(replacement)bindProductCard(replacement);
    repairProductImage(target,entity);
  },{once:true});
  if(img.complete&&!img.naturalWidth)img.dispatchEvent(new Event('error'));
}

function refreshMissingProductImages(){
  const target=page;
  for(const {media} of missingProductMedia(target))repairProductImage(target,media.entity||media.title);
}

function bindResultEvents(){
  document.querySelectorAll('.space-simulator').forEach(box=>{
    updateSpaceSimulator(box);
    box.addEventListener('input',event=>{if(event.target.matches('input'))updateSpaceSimulator(box,true);});
    box.addEventListener('click',event=>{
      const selected=event.target.closest('[data-space-option]');
      if(!selected)return;
      box.querySelectorAll('[data-space-option]').forEach(button=>button.setAttribute('aria-pressed',String(button===selected)));
      updateSpaceSimulator(box,true);
    });
  });
  document.querySelectorAll('.comparison-thumb').forEach(img=>img.addEventListener('error',()=>img.remove(),{once:true}));
  document.querySelectorAll('[data-product-entity]').forEach(bindProductCard);
  const state=
    controls.get(active)||{};

  document
    .querySelectorAll(
      '.calculator input'
    )
    .forEach(input=>{
      if(
        state[
          input.dataset.field
        ]!=null
      ){
        input.value=
          state[
            input.dataset.field
          ];
      }

      const out=
        input.previousElementSibling;

      if(out){
        out.value=
          `${input.value} ${
            input.dataset.unit
          }`;
      }
    });

  $('#back').onclick=()=>{
    if(historyLoaded){
      openHistory();
    }else{
      go('selection');
      save();
    }
  };

  $('#fresh').onclick=
    reset;

  const saveButton=$('#save-page');
  if(saveButton){
    saveButton.onclick=openHistory;
  }

  $('#result').oninput=e=>{
    if(
      !e.target.matches(
        '.calculator input'
      )
    ){
      return;
    }

    const out=
      e.target
        .previousElementSibling;

    if(out){
      out.value=
        `${e.target.value} ${
          e.target.dataset.unit
        }`;
    }

    controls.set(
      active,
      {
        ...(controls.get(active)||{}),
        [
          e.target.dataset.field
        ]:e.target.value
      }
    );

    updateCalc();

    save();
  };

  $('#result').onchange=e=>{
    const k=
      e.target.dataset.check;

    if(!k){
      return;
    }

    if(e.target.checked){
      checks.add(k);
    }else{
      checks.delete(k);
    }

    save();
  };

  $('#result').onclick=e=>{
    const row=
      e.target.closest(
        '[data-choice]'
      );

    if(!row){
      return;
    }

    const container=
      row.closest(
        '.module,'+
        '.terminal-block,'+
        '.magazine-story,'+
        '.magazine-feature,'+
        '.ice-section,'+
        '.minimal-section,'+
        '.app-panel,'+
        '.neon-panel'
      );

    const result=
      container
        ?.querySelector(
          '.choice-result'
        );

    if(result){
      result.textContent=
        '✓ 当前选择：'+
        [...row.children]
          .map(
            x=>x.textContent
          )
          .join(' · ');
    }
  };
}

/* =========================================================
   七种独立 Renderer Router
========================================================= */

function show(){
  const v=
    plan.variants[active];

  const renderers={
    hand:renderHand,
    terminal:renderTerminal,
    magazine:renderMagazine,
    ice:renderIce,
    minimal:renderMinimal,
    app:renderApp,
    neon:renderNeon
  };

  $('#result').className=
    `result layout-${v.layout}`;

  $('#result').innerHTML=
    renderers[v.layout](
      page,
      plan,
      v
    );

  bindResultEvents();

  go('result');

  updateCalc();

  save();
  refreshMissingProductImages();
}

/* =========================================================
   请求 / Loading
========================================================= */

function loading(on,i){
  let box=
    $('#page-loading');

  if(on){
    if(!box){
      box=
        document.createElement(
          'div'
        );

      box.id=
        'page-loading';

      document.body.append(box);
    }

    box.innerHTML=`
      <div>
        <span>
          ✦
        </span>

        <h2>
          正在展开「${
            esc(
              layouts[
                plan.variants[i].layout
              ][0]
            )
          }」
        </h2>

        <p>
          AI 正在整理统一答案、
          品牌候选、比较依据与行动建议…
        </p>

        <i></i>

        <small>
          通常需要 15–60 秒，
          请不要关闭页面
        </small>
      </div>
    `;

    box.classList.add(
      'show'
    );
  }else{
    box?.classList.remove(
      'show'
    );
  }
}

async function openVariant(i){
  if(
    busy||
    !plan?.variants[i]
  ){
    return;
  }

  active=i;

  $('#plan-error').textContent='';

  if(!pages.has(i)){
    busy=true;

    loading(true,i);

    renderPlans();

    try{
      const r=
        await fetch(
          '/api/page',
          {
            method:'POST',

            headers:{
              'Content-Type':
                'application/json'
            },

            body:
              JSON.stringify({
                sessionId:
                  plan.sessionId,
                variantIndex:i
              }),

            signal:
              AbortSignal.timeout(
                110000
              )
          }
        );

      const d=
        await r.json();

      if(!r.ok){
        throw Error(
          d.error||
          '生成失败'
        );
      }

      /*
       * 七套页面共用同一份内容数据。
       * Renderer 只改变表现形式。
       */
      for(
        let n=0;
        n<7;
        n++
      ){
        pages.set(n,d);
      }

    }catch(e){
      $('#plan-error')
        .textContent=
          e.name==='TimeoutError'
            ? '生成时间较长，请再次点击重试。'
            : e.message;
    }finally{
      busy=false;

      loading(false);

      renderPlans();
    }
  }

  if(pages.has(i)){
    page=
      pages.get(i);

    checks=
      checksets.get(i)||
      new Set();

    checksets.set(
      i,
      checks
    );

    show();
    autoSaveCurrentProject();
  }
}

function reset(){
  localStorage.removeItem(
    storeKey
  );

  plan=null;
  page=null;
  query='';
  active=-1;
  currentProjectId='';
  historyLoaded=false;
  projectHasPage=false;
  window.history.replaceState(null,'',location.pathname+location.search);

  pages.clear();
  checksets.clear();
  controls.clear();

  $('#query').value='';
  $('#image-notes').value='';
  imageFiles.length=0;
  $('#reference-images').value='';
  renderImageList();

  go('start');
}

/* =========================================================
   Selection events
========================================================= */

$('#form-grid').onclick=e=>{
  const b=
    e.target.closest(
      '[data-variant]'
    );

  if(b){
    openVariant(
      Number(
        b.dataset.variant
      )
    );
  }
};

$('#new-query').onclick=
  reset;

function renderImageList(){
  const box=
    $('#image-list');

  if(!box){
    return;
  }

  box.innerHTML=
    imageFiles.length
      ? imageFiles
        .map((f,i)=>
          `
            <span title="${esc(f.name)}">
              ${esc(clip(f.name,22))}
              <button type="button" data-remove-image="${i}" aria-label="删除 ${esc(f.name)}">×</button>
            </span>
          `
        )
        .join('')
      : '<small>未添加图片</small>';
}

$('#image-list').onclick=e=>{
  const btn=
    e.target.closest(
      '[data-remove-image]'
    );

  if(!btn){
    return;
  }

  imageFiles.splice(
    Number(btn.dataset.removeImage),
    1
  );

  $('#reference-images').value='';
  renderImageList();
};

$('#reference-images').onchange=e=>{
  imageFiles.push(
    ...[...e.target.files]
      .filter(f=>
        /^image\//.test(f.type)
      )
      .slice(0,4-imageFiles.length)
      .map(
        file=>({file,name:file.name,type:file.type,size:file.size})
      )
  );

  e.target.value='';

  renderImageList();
};

function buildQuery(){
  const main=
    $('#query')
      .value
      .trim();

  const notes=
    $('#image-notes')
      .value
      .trim();

  if(
    !imageFiles.length&&
    !notes
  ){
    return main;
  }

  return [
    main,
    '',
    '【参考图片上下文】',
    imageFiles.length
      ? `用户上传了 ${imageFiles.length} 张参考图片，文件名：${imageFiles.map(f=>f.name).join('、')}。请真实读取图片中的文字、物体、布局、颜色和可见信息；若图片无法识别或信息不清晰，必须标注“图片信息待核实”。`
      : '用户没有选择图片文件，但提供了图片相关说明。',
    notes
      ? `图片说明：${notes}`
      : '图片说明：用户暂未填写，请直接根据图片可见内容分析，不要臆测看不清的细节。'
  ].join('\n');
}

function compressImage(file){
  return new Promise((resolve,reject)=>{
    const img=new Image();
    const url=URL.createObjectURL(file);

    img.onload=()=>{
      const max=1280;
      const scale=Math.min(
        1,
        max/Math.max(img.width,img.height)
      );
      const canvas=document.createElement('canvas');

      canvas.width=Math.max(
        1,
        Math.round(img.width*scale)
      );
      canvas.height=Math.max(
        1,
        Math.round(img.height*scale)
      );

      canvas
        .getContext('2d')
        .drawImage(
          img,
          0,
          0,
          canvas.width,
          canvas.height
        );

      URL.revokeObjectURL(url);

      const dataUrl=
        canvas.toDataURL(
          file.type==='image/png'
            ? 'image/png'
            : 'image/jpeg',
          .82
        );

      resolve({
        name:file.name,
        mimeType:dataUrl.slice(5,dataUrl.indexOf(';')),
        data:dataUrl.split(',')[1]
      });
    };

    img.onerror=()=>{
      URL.revokeObjectURL(url);
      reject(
        Error('图片压缩失败。')
      );
    };

    img.src=url;
  });
}

function readImageFile(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();

    reader.onload=()=>{
      const dataUrl=
        String(reader.result||'');

      if(!dataUrl.includes(',')){
        reject(
          Error('图片读取失败，请换一张图片。')
        );
        return;
      }

      resolve({
        name:file.name,
        mimeType:
          dataUrl
            .slice(5,dataUrl.indexOf(';'))||
          file.type||
          'image/png',
        data:dataUrl.split(',')[1]
      });
    };

    reader.onerror=()=>reject(
      Error('图片读取失败，请换一张图片。')
    );

    reader.readAsDataURL(file);
  });
}

async function buildImages(){
  return Promise.all(
    imageFiles.map(
      async x=>{
        try{
          return await compressImage(x.file);
        }catch{
          return readImageFile(x.file);
        }
      }
    )
  );
}

/* =========================================================
   Generate Query
========================================================= */

$('#query-form').onsubmit=
  async e=>{
    e.preventDefault();

    if(busy){
      return;
    }

    const q=
      buildQuery();

    if(!q){
      return;
    }

    busy=true;

    $('#generate').disabled=
      true;

    $('#error').textContent=
      '';

    $('#generate').textContent=
      imageFiles.length
        ? '正在读取图片并理解需求…'
        : '正在理解需求与组织统一答案…';

    try{
      const images=
        await buildImages();

      const r=
        await fetch(
          '/api/plan',
          {
            method:'POST',

            headers:{
              'Content-Type':
                'application/json'
            },

            body:
              JSON.stringify({
                query:q,
                images
              }),

            signal:
              AbortSignal.timeout(
                110000
              )
          }
        );

      const d=
        await r.json();

      if(!r.ok){
        throw Error(
          d.error||
          '生成失败'
        );
      }

      plan=d;

      query=q;

      currentProjectId='';
      historyLoaded=false;

      pages.clear();
      checksets.clear();
      controls.clear();

      $('#selection-title')
        .textContent=
          plan.title;

      $('#selection-query')
        .textContent=
          q;

      busy=false;

      renderPlans();

      go('selection');

      save();
      autoSaveCurrentProject();

    }catch(e){
      $('#error')
        .textContent=
          e.name==='TimeoutError'
            ? '服务响应较慢，请再试一次。'
            : e.message;

    }finally{
      busy=false;

      $('#generate').disabled=
        false;

      $('#generate').textContent=
        '✦ 让 AI 生成专属网页';
    }
  };

/* =========================================================
   Persistent history
========================================================= */

let autoSavePromise=null;

async function autoSaveCurrentProject(){
  const hasGeneratedPage=
    Number.isInteger(active)&&pages.has(active);

  if(
    !historyEnabled||
    autoSavePromise||
    !plan?.sessionId||
    (currentProjectId&&(!hasGeneratedPage||projectHasPage))
  ){
    return;
  }

  autoSavePromise=(async()=>{
    const response=await fetch('/api/projects',{
      method:'POST',
      headers:userHeaders({
        'Content-Type':'application/json'
      }),
      body:JSON.stringify({
        sessionId:plan.sessionId,
        variantIndex:hasGeneratedPage?active:undefined,
        projectId:currentProjectId||undefined
      })
    });
    const data=await response.json();

    if(!response.ok){
      throw Error(data.error||'无法写入历史记录。');
    }

    currentProjectId=data.id;
    projectHasPage=hasGeneratedPage;
    save();
  })();

  try{
    await autoSavePromise;
  }catch(error){
    console.error('[history:auto-save]',error);
  }finally{
    autoSavePromise=null;
    if(
      currentProjectId&&
      !projectHasPage&&
      Number.isInteger(active)&&
      pages.has(active)
    ){
      autoSaveCurrentProject();
    }
  }
}

function historyCard(project){
  const date=new Date(project.updatedAt||project.createdAt);

  return `
    <article class="history-card" data-project="${esc(project.id)}" tabindex="0" role="link" aria-label="重新打开 ${esc(project.query)}">
      <div class="history-card-preview">
        <span>QUERY</span>
        <b>${esc(clip(project.title,36))}</b>
      </div>
      <div class="history-card-copy">
        <time>${esc(Number.isNaN(date.getTime())?'':date.toLocaleString('zh-CN'))}</time>
        <h2>${esc(clip(project.query,72))}</h2>
        <p>${esc(clip(project.title,110))}</p>
        <div>
          <button data-open-project="${esc(project.id)}">重新打开</button>
          <button class="danger" data-delete-project="${esc(project.id)}">删除</button>
        </div>
      </div>
    </article>
  `;
}

async function openHistory(){
  go('history');
  const status=$('#history-status');
  const list=$('#history-list');
  status.textContent='正在读取历史页面…';
  list.innerHTML='';

  try{
    const response=await fetch('/api/projects',{
      headers:userHeaders()
    });
    const data=await response.json();

    if(!response.ok){
      throw Error(data.error||'无法读取历史页面。');
    }

    status.textContent=data.projects.length
      ? `共 ${data.projects.length} 条搜索记录`
      : '还没有搜索记录。成功生成结果后会自动出现在这里。';
    list.innerHTML=data.projects.map(historyCard).join('');
  }catch(error){
    status.textContent=error.message;
  }
}

async function openSavedProject(id){
  go('history');
  const status=$('#history-status');
  status.textContent='正在打开页面…';

  try{
    const response=await fetch('/api/projects/'+encodeURIComponent(id),{
      headers:userHeaders()
    });
    const data=await response.json();

    if(!response.ok){
      throw Error(data.error||'无法打开历史页面。');
    }

    plan=data.plan;
    query=data.query;
    active=data.variantIndex;
    page=data.page;
    currentProjectId=data.id;
    projectHasPage=Boolean(data.page);
    historyLoaded=true;
    pages.clear();
    checks=new Set();
    $('#query').value=query;
    window.history.replaceState(null,'','#project='+encodeURIComponent(id));
    if(page){
      pages.set(active,page);
      save();
      show();
    }else{
      active=-1;
      $('#selection-title').textContent=plan.title;
      $('#selection-query').textContent=query;
      renderPlans();
      save();
      go('selection');
    }
  }catch(error){
    status.textContent=error.message;
  }
}

$('#history-open').onclick=openHistory;
$('#history-back').onclick=()=>{
  window.history.replaceState(null,'',location.pathname+location.search);
  go('start');
};
$('#history-new').onclick=reset;
$('#history-list').onclick=async event=>{
  const open=event.target.closest('[data-open-project]');
  if(open){
    await openSavedProject(open.dataset.openProject);
    return;
  }

  const remove=event.target.closest('[data-delete-project]');
  if(!remove){
    const card=event.target.closest('[data-project]');
    if(card)await openSavedProject(card.dataset.project);
    return;
  }
  if(!confirm('确定删除这个历史页面吗？'))return;

  const response=await fetch(
    '/api/projects/'+encodeURIComponent(remove.dataset.deleteProject),
    {method:'DELETE',headers:userHeaders()}
  );
  if(response.ok){
    await openHistory();
  }else{
    const data=await response.json();
    $('#history-status').textContent=data.error||'删除失败。';
  }
};

$('#history-list').onkeydown=event=>{
  if(event.key!=='Enter'&&event.key!==' ')return;
  if(event.target.closest('button'))return;
  const card=event.target.closest('[data-project]');
  if(!card)return;
  event.preventDefault();
  openSavedProject(card.dataset.project);
};

/* =========================================================
   Restore
========================================================= */

async function restore(){
  let s;

  try{
    s=
      JSON.parse(
        localStorage.getItem(
          storeKey
        )
      );
  }catch{}

  if(
    !s?.plan?.sessionId
  ){
    return;
  }

  query=
    s.query||'';

  currentProjectId=
    s.currentProjectId||'';

  projectHasPage=
    s.projectHasPage??Boolean(
      currentProjectId&&Object.keys(s.pages||{}).length
    );

  historyLoaded=false;

  $('#query').value=
    query;

  try{
    const r=
      await fetch(
        '/api/session/'+
        encodeURIComponent(
          s.plan.sessionId
        )
      );

    const fresh=
      await r.json();

    if(!r.ok){
      throw Error();
    }

    plan={
      ...fresh
    };

    delete plan.pages;

    Object.entries({...s.pages,...fresh.pages}).forEach(([k,v])=>{
      const cached=s.pages?.[k];
      for(const entry of missingProductMedia(v)){
        const old=(cached?.sections||[]).filter(section=>section.type==='product_image').flatMap(section=>section.media||[]).find(media=>media.url&&(media.entity||media.title)===(entry.media.entity||entry.media.title));
        if(old)Object.assign(entry.media,old);
      }
      pages.set(Number(k),v);
    });

    Object.entries(
      s.checks||{}
    ).forEach(
      ([k,v])=>
        checksets.set(
          Number(k),
          new Set(v)
        )
    );

    Object.entries(
      s.controls||{}
    ).forEach(
      ([k,v])=>
        controls.set(
          Number(k),
          v
        )
    );

    $('#selection-title')
      .textContent=
        plan.title;

    $('#selection-query')
      .textContent=
        query;

    renderPlans();

    if(
      s.showResult&&
      pages.has(s.active)
    ){
      active=
        s.active;

      page=
        pages.get(active);

      checks=
        checksets.get(active)||
        new Set();

      show();
    }else{
      go('selection');
    }

  }catch{
    const savedPages=Object.entries(s.pages||{});
    if(savedPages.length){
      plan=s.plan;
      savedPages.forEach(([k,v])=>pages.set(Number(k),v));
      Object.entries(s.checks||{}).forEach(([k,v])=>checksets.set(Number(k),new Set(v)));
      Object.entries(s.controls||{}).forEach(([k,v])=>controls.set(Number(k),v));
      $('#selection-title').textContent=plan.title;
      $('#selection-query').textContent=query;
      renderPlans();
      if(s.showResult&&pages.has(s.active)){
        active=s.active;page=pages.get(active);checks=checksets.get(active)||new Set();show();
      }else go('selection');
      return;
    }
    $('#error')
      .textContent=
        '上次方案已过期，原 Query 已为你保留，请重新生成。';

    localStorage.removeItem(
      storeKey
    );

    go('start');
  }
}

/* =========================================================
   Health
========================================================= */

const healthRequest=fetch('/api/health')
  .then(
    r=>r.json()
  )
  .then(s=>{
    historyEnabled=Boolean(s.historyEnabled);
    $('#history-open').hidden=!historyEnabled;
    const saveButton=$('#save-page');
    if(saveButton)saveButton.hidden=!historyEnabled;
    if(historyEnabled&&plan&&!currentProjectId){
      autoSaveCurrentProject();
    }

    $('#connection').textContent=
      s.ready
        ? '● 模型已连接 · 内容统一 · 七种形态'
        : '请先配置模型密钥';
  })
  .catch(()=>{
    $('#connection').textContent=
      '服务正在唤醒，首次打开可能需要约一分钟';
  });

healthRequest.finally(()=>{
  const match=location.hash.match(/^#project=([a-f0-9-]{36})$/i);
  if(match&&historyEnabled){
    openSavedProject(match[1]);
  }else{
    restore();
  }
});
