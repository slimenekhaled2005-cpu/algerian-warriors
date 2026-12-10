// The editable text filters options. Only a committed option has an identifier.
function fold(value) {
  return value.normalize('NFKD').toLowerCase().replace(/\p{M}|ـ/gu,'')
    .replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/œ/g,'oe').replace(/[^\p{L}\p{N}]/gu,'');
}
export function createPicker(root, name, translate, changed) {
  const box=document.createElement('input'), label=document.createElement('label');
  const shell=document.createElement('div'), list=document.createElement('ul'), hint=document.createElement('div');
  const panel=document.createElement('div'), arrow=document.createElement('span');
  const isWilaya=name==='wilaya';
  let items=[],selected=null,matches=[],active=-1,open=false;
  box.id=name+'Search'; label.htmlFor=box.id;
  box.type='text'; box.autocomplete='off'; box.spellcheck=false;
  box.setAttribute('role','combobox'); box.setAttribute('aria-autocomplete','list');
  box.setAttribute('aria-required','true'); box.setAttribute('aria-expanded','false');
  list.id=name+'Options';list.setAttribute('role','listbox');box.setAttribute('aria-controls',list.id);
  arrow.className='location-arrow';arrow.setAttribute('aria-hidden','true');shell.className='location-control';
  panel.className='location-panel';panel.inert=true;hint.className='location-hint';hint.setAttribute('role','status');
  shell.append(box,arrow);panel.append(list,hint);root.append(label,shell,panel);
  const display=item=>translate(item.fr,item.ar);
  function captions(){
    label.textContent=isWilaya?translate('Wilaya','الولاية'):translate('Commune','البلدية');
    list.setAttribute('aria-label',label.textContent);
    box.placeholder=open?(isWilaya?translate('Search Wilaya','ابحث عن الولاية'):translate('Search commune','ابحث عن البلدية')):
      isWilaya?translate('Select Wilaya','اختر الولاية'):box.disabled?translate('Select a Wilaya first.','اختر الولاية أولًا.'):translate('Select Commune','اختر البلدية');
  }
  function highlight(index,scroll=false){
    active=index;
    [...list.children].forEach((el,i)=>el.classList.toggle('active',i===active));
    const opt=list.children[active];
    if(opt){box.setAttribute('aria-activedescendant',opt.id);if(scroll)opt.scrollIntoView({block:'nearest'});}
    else box.removeAttribute('aria-activedescendant');
  }
  function filter(){
    const q=fold(box.value);
    matches=items.filter(item=>[item.fr,item.ar,...item.aliases||[],...(isWilaya?[item.id]:[])].some(v=>fold(v).includes(q)));
    list.replaceChildren(...matches.map(item=>{
      const li=document.createElement('li');li.id=name+'-opt-'+item.id;li.dataset.id=item.id;li.setAttribute('role','option');
      li.setAttribute('aria-selected',String(item.id===selected?.id));
      const title=document.createElement('span');title.textContent=display(item);
      const secondary=document.createElement('small');secondary.textContent=translate(item.ar,item.fr);secondary.dir='auto';
      li.append(title,secondary);return li;
    }));
    hint.textContent=matches.length?'':translate('No results found.','لا توجد نتائج مطابقة.');
    const current=matches.findIndex(item=>item.id===selected?.id);
    highlight(current>=0?current:matches.length?0:-1);
    if(current>=0)list.scrollTop=list.children[current].offsetTop-list.offsetTop;
    else list.scrollTop=0;
  }
  function collapse(){
    open=false;panel.inert=true;box.setAttribute('aria-expanded','false');
    root.classList.remove('expanded');box.removeAttribute('aria-activedescendant');
    box.value=selected?display(selected):'';captions();
  }
  function expand(clear=true){
    if(open||box.disabled)return;
    open=true;panel.inert=false;root.classList.add('expanded');box.setAttribute('aria-expanded','true');
    if(clear)box.value='';captions();filter();
  }
  function commit(item){
    if(!item)return;selected=item;collapse();changed();
  }
  shell.onpointerdown=e=>{
    if(e.target!==arrow || box.disabled)return;
    e.preventDefault();box.focus();if(open)collapse();else expand();
  };
  box.onclick=()=>expand();
  box.oninput=()=>{if(!open)expand(false);else filter();};
  box.onkeydown=e=>{
    if(e.isComposing)return;
    if(['ArrowDown','ArrowUp','Enter'].includes(e.key)&&!open){
      e.preventDefault();expand();return;
    }
    if(!open)return;
    if(e.key==='Escape'){e.preventDefault();collapse();}
    if(e.key==='Enter'){e.preventDefault();commit(matches[active]);}
    if(['ArrowDown','ArrowUp'].includes(e.key)){
      e.preventDefault();highlight(Math.min(matches.length-1,Math.max(0,active+(e.key==='ArrowDown'?1:-1))),true);
    }
  };
  box.onfocus=()=>box.select();
  box.onblur=collapse;
  list.onmousedown=e=>e.preventDefault();
  list.onclick=e=>{const li=e.target.closest('[role=option]');if(li)commit(matches.find(x=>x.id===li.dataset.id));};
  return {get value(){return selected;},set(rows,enabled){items=rows;selected=rows.find(x=>x.id===selected?.id)||null;box.disabled=!enabled;collapse();},clear(){selected=null;collapse();}};
}
