for (const nav of document.querySelectorAll("nav[data-ts-menu]")) (function routes(nav,preview=false) {
  const items=[...nav.children], links=items.slice();
  const home=items[0]?.matches('[data-ts-home],a[rel~=home],a[data-ts-keep]')?links.shift():null;
  // A priority link can stay outside the disclosure if there is space.
  const keep=links.length>2 && links.at(-1).matches('a[data-ts-keep]')?links.at(-1):null;
  const doc=nav.ownerDocument, win=doc.defaultView;
  if(items.length<2)return;
  const trigger=doc.createElement('button'), panel=doc.createElement('div');
  if(links.length<2 || !('popoverTargetElement' in trigger) ||
    !items.every(a=>a.matches(preview?'span':'a[href]:not([hidden])') || (a===home&&a.matches('span[data-ts-home]'))))return;
  trigger.className='ts-fold';
  trigger.type='button';
  trigger.hidden=true;
  const name=nav.dataset.tsMenu || (nav.matches(':lang(de)')?'Menü':'Menu');
  trigger.setAttribute('aria-label',name);
  const label=doc.createElement('span');
  label.textContent=name;
  trigger.append(label);
  panel.className='ts-routes';
  const focused=doc.activeElement;
  panel.append(...links);
  nav.append(trigger,panel);
  trigger.popoverTargetElement=panel;
  const rect=el=>el.getBoundingClientRect();
  const open=()=>panel.matches(':popover-open');
  let width, reach;
  function layout() {
    if(open())return;
    const active=doc.activeElement;
    trigger.hidden=true;
    panel.removeAttribute('popover');
    if(keep?.parentNode===nav)panel.append(keep);
    width=doc.documentElement.clientWidth;
    reach=0;
    if(width<=760) {
      const row=win.getComputedStyle(nav).flexDirection==='row';
      const range=doc.createRange();
      const bounds=items.map(link=>{
        range.selectNodeContents(link);
        return range.getBoundingClientRect();
      });
      const mid=items.map(rect).map(r=>r.top+r.height/2);
      const scattered=row ? Math.max(...mid)-Math.min(...mid)>5 : items.length>2;
      const broken=bounds.some((b,i)=>b.height>parseFloat(win.getComputedStyle(items[i]).fontSize)*1.72);
      if(scattered || broken || bounds.some(b=>b.left<0 || b.right>width)) {
        if(!broken)reach=Math.ceil(Math.max(...bounds.slice(home?1:0).map(b=>b.width)))+14;
        panel.popover='auto';
        trigger.hidden=false;
        label.hidden=false;
        if(trigger.scrollWidth>trigger.clientWidth+1 || (row&&home&&rect(home).bottom<rect(trigger).top))label.hidden=true;
        if(keep&&row&&!label.hidden){
          nav.append(keep);
          const box=rect(keep),t=rect(trigger);
          range.selectNodeContents(keep);
          const cut=range.getBoundingClientRect().height>parseFloat(win.getComputedStyle(keep).fontSize)*1.72;
          if(box.top>=t.bottom || cut || (home&&rect(home).bottom<t.top))panel.append(keep);
        }
      }
    }
    if(!preview) {
      if(active===trigger)(trigger.hidden?links[0]:trigger).focus({preventScroll:true});
      if(links.includes(active)){
        const target=!trigger.hidden&&panel.contains(active)?trigger:active;
        if(target!==doc.activeElement)target.focus({preventScroll:true});
      }
    }
  }
  // A portrait or a short index can leave a clear strip under the
  // trigger. Use that space first. Opaque paper protects a busy view.
  function place() {
    const r=rect(trigger), h=doc.documentElement.clientHeight, w=doc.documentElement.clientWidth;
    const down=h-r.bottom>=r.top, left=r.left+r.width/2<w/2;
    const edge=Math.max(0,down?r.bottom:h-r.top)+4;
    panel.toggleAttribute('data-up',!down);
    panel.removeAttribute('data-rail');
    panel.style.setProperty('--room',Math.max(1,w-20)+'px');
    Object.assign(panel.style,{
      top:(down?edge:h-edge)+'px',
      left:'clamp(10px, '+(left?r.left+'px':'calc('+r.right+'px - var(--sheet))')+', '+(w-10)+'px - var(--sheet))',
      maxHeight:Math.max(1,h-edge-10)+'px'
    });
    if(!reach || !down)return;
    const host=nav.parentElement, page=rect(host);
    const bottom=edge+Math.max(44,parseFloat(win.getComputedStyle(nav).fontSize)*2.65)*links.length;
    const x=left?r.left-6:r.right-reach+6;
    if(bottom>Math.min(page.bottom,h)-10 || x<page.left || x+reach>page.right)return;
    for(const node of host.children){
      if(node===nav)continue;
      const b=rect(node);
      if(b.width && b.height && b.left<x+reach+10 && b.right>x-10 && b.top<bottom+10 && b.bottom>edge)return;
    }
    panel.style.left=x+'px';
    panel.style.setProperty('--reach',reach+'px');
    panel.dataset.rail=left?'left':'right';
  }
  const close=()=>{if(open())panel.hidePopover()};
  panel.addEventListener('beforetoggle',e=>{
    if(e.newState==='open') {
      place();
      win.addEventListener('scroll',close,{passive:true});
    }else{
      win.removeEventListener('scroll',close);
      panel.scrollTop=0;
    }
  });
  trigger.addEventListener('focusout',outside);
  panel.addEventListener('focusout',outside);
  function outside({relatedTarget:to}){if(to&&to!==trigger&&!panel.contains(to))close()}
  panel.addEventListener('click',e=>{if(e.target.closest('a'))close()});
  if(preview)return ()=>{close();layout()};
  let queued;
  win.addEventListener('resize',()=>{
    if(queued)return;
    queued=win.requestAnimationFrame(()=>{
      queued=0;
      if(width!==doc.documentElement.clientWidth){close();layout()}
      else if(open())place();
    });
  });
  layout();
  if(links.includes(focused))(trigger.hidden||!panel.contains(focused)?focused:trigger).focus({preventScroll:true});
  doc.fonts.ready.then(layout);
})(nav);
