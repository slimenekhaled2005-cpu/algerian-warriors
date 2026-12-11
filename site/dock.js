(() => {
  const routes = [
    ['/', 'Home','الرئيسية','M3 10l9-7 9 7v11h-6v-7H9v7H3z'],
    ['philosophy','Philosophy','الفلسفة','M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1z M12 6v14'],
    ['/journal','Journal','الدفتر','M5 3h14v18H5z M8 3v18 M11 8h5'],
    ['/alliance','Alliance','التحالف','M3 15l6-6 4 4 3-3 5 5 M3 19l6-6 4 4 3-3 5 5'],
    ['/join','Join AW','انضم','M12 4a4 4 0 1 0 .1 0 M4 21q0-8 8-8 M18 13v8 M14 17h8'],
    ['more','More','المزيد','M4 7h16 M4 12h16 M4 17h16']
  ];
  const groups={philosophy:[['/philosophy/mindset','Warrior mindset','عقلية المحارب'],['/philosophy/mind','The Mind','العقل'],['/philosophy/body','The Body','الجسد'],['/philosophy/spirit','The Spirit','الروح'],['/philosophy/code','The Code','الميثاق']],more:[['https://study.algerianwarriors.com/','AW STUDY','AW STUDY — الدراسة'],['/order','Order the Journal','اطلب الدفتر'],['/privacy-ar','الخصوصية بالعربية','الخصوصية بالعربية'],['/privacy-en','Privacy in English','الخصوصية بالإنجليزية']]};
  const dock=document.createElement('nav');
  dock.className='aw-dock';
  document.body.append(dock);
  document.documentElement.classList.add("aw-with-dock");
  const measure = () => document.documentElement.style.setProperty("--aw-dock-height", dock.offsetHeight+"px");
  new ResizeObserver(measure).observe(dock);
  let trigger;
  function close(focus=false){
    dock.querySelector('.aw-menu')?.remove();
    if(trigger){trigger.setAttribute('aria-expanded','false');if(focus)trigger.focus();trigger=null;}
  }
  function render(){
    close();
    const lang=document.documentElement.lang==='ar'?2:1;
    dock.setAttribute('aria-label',lang===2?'التنقل الرئيسي':'Main navigation');
    dock.replaceChildren();
    for(const item of routes){
      const [path,,,icon]=item, group=groups[path];
      const el=document.createElement(group?'button':'a');
      const active=group?group.some(r=>r[0]===location.pathname):path===location.pathname;
      if(active)el.className='current';
      if(group){
        el.type='button';el.setAttribute('aria-expanded','false');
        el.onclick=()=>{
          const wasOpen=trigger===el;close();if(wasOpen)return;
          trigger=el;el.setAttribute('aria-expanded','true');
          const menu=document.createElement('div');menu.className='aw-menu';menu.id='aw-subnav';el.setAttribute('aria-controls',menu.id);
          group.forEach(r=>{const a=document.createElement('a');a.href=r[0];a.textContent=r[lang];if(r[0]===location.pathname)a.setAttribute('aria-current','page');menu.append(a)});
          el.after(menu);menu.firstChild.focus();
        };
      }else{el.href=path;if(active)el.setAttribute('aria-current','page');}
      el.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icon+'"/></svg><span>'+item[lang]+'</span>';dock.append(el);
    }
  }
  render();new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&trigger)close(true)});
  document.addEventListener('pointerdown',e=>{if(!dock.contains(e.target))close()});
  dock.addEventListener('focusout',e=>{if(e.relatedTarget&&!dock.contains(e.relatedTarget))close()});
})();
