import {page as originalPage} from './brand-rc05.mjs';
export * from './brand-rc05.mjs';
const origin="https://www.algerianwarriors.com";
const pillars={"mind":{"title":"The Mind","ar":"العقل","enText":"Train your mind as you train your body. Read to understand, ask about what you do not know, and reconsider your beliefs when you find a better answer. Knowledge broadens your perspective. That perspective helps you decide what deserves your time and effort. The value of what you learn shows in the decisions you make each day.","arText":"درّب عقلك كما تدرّب جسدك. اقرأ لتفهم، واسأل عمّا لا تعرف، وراجع قناعاتك حين يظهر لك ما هو أصحّ. المعرفة توسّع رؤيتك، والرؤية تساعدك على اختيار ما يستحق وقتك وجهدك. وتظهر قيمة ما تعلّمته في القرارات التي تتخذها كل يوم.","description":"Train your mind through learning, critical thinking and thoughtful daily decisions."},"body":{"title":"The Body","ar":"الجسد","enText":"Strength is built on ordinary days. Train regularly, eat well, and get enough sleep. Respect your body’s limits and work to extend them gradually. Beyond appearance, strength shows in what your body can endure and in the habits you keep even when enthusiasm fades.","arText":"تُبنى القوة في الأيام العادية. تدرب بانتظام، وأحسن تغذيتك، وخذ كفايتك من النوم. احترم حدود جسدك واعمل على توسيعها بالتدرّج. قوة الجسد ليست في مظهره وحده، بل في قدرته على التحمّل وفي العادات التي تحافظ عليها حتى حين يخفت الحماس.","description":"Build physical discipline through regular training, balanced habits, recovery and gradual progress."},"spirit":{"title":"The Spirit","ar":"الروح","enText":"Carry your Algerian identity with pride. Learn your history so you understand what you carry forward and what you want to contribute. Be sincere in your work when no one sees you, and support those who walk beside you. A warrior’s honour lies in sincere intentions and generous deeds. The mark you leave on other lives is your legacy.","arText":"احمل هويتك الجزائرية باعتزاز، وتعرّف إلى تاريخك لتفهم ما تحمله وما تريد أن تضيف إليه. أخلص في عملك حين لا يراك أحد، وكن سندًا لمن يسير معك. شرف المحارب في صدق نيّته وكرم فعله، وإرثه في الأثر الذي يتركه في حياة غيره.","description":"Explore Algerian identity, sincere intentions, generosity and meaningful contribution."},"code":{"title":"The Code","ar":"الميثاق","enText":"Belonging to Algerian Warriors is a responsibility you live up to through your actions. Keep your word, put respect before pride, and let your ambition outweigh your desire for attention. When you make a mistake, own it and put it right. The value of the Code shows when following it is harder than ignoring it.","arText":"الانتماء إلى Algerian Warriors مسؤولية تُثبتها أفعالك. أوفِ بكلمتك، وقدّم الاحترام على الكبرياء، واجعل طموحك أكبر من رغبتك في لفت الأنظار. إذا أخطأت، اعترف بخطئك وأصلحه. قيمة الميثاق تظهر حين يكون الالتزام به أصعب من تجاهله.","description":"Explore the Algerian Warriors principles of responsibility, respect, integrity and keeping your word."}};
const e=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function metadata(html,title,description){
  html=html.replace(/<title>[\s\S]*?<\/title>/i,'<title>'+e(title)+'</title>').replace(/<meta property="og:title" content="[^"]*">/i,'<meta property="og:title" content="'+e(title)+'">');
  if(!/<meta\s+name=["']description["']/i.test(html))html=html.replace(/<\/title>/i,'</title><meta name="description" content="'+e(description)+'">');
  if(!/<meta\s+property=["']og:description["']/i.test(html))html=html.replace(/<\/title>/i,'</title><meta property="og:description" content="'+e(description)+'">');
  return html;
}
export function page(file,path){
 let html=originalPage(file,path);
 const key=String(path).match(/^\/philosophy\/(mind|body|spirit|code)$/)?.[1];
 if(key){
   const d=pillars[key],title=d.title+' | Algerian Warriors';
   html=metadata(html,title,d.description);
   if(key==='body') html=html.replace(/<\/title>/i,'</title><meta name="googlebot" content="noindex,follow">');
   html=html.replace('<main><small></small><h1></h1><p></p></main><nav></nav>','<main><small>Our philosophy'+(key==='code'?'':' · Draft for review')+'</small><h1>'+e(d.title)+'</h1><p>'+e(d.enText)+'</p></main><nav aria-label="Our philosophy"><a href="/philosophy/mindset">The Warrior Mindset</a>'+Object.entries(pillars).map(([k,v])=>'<a href="/philosophy/'+k+'"'+(key===k?' aria-current="page"':'')+'>'+e(v.title)+'</a>').join('')+'</nav>');
 }
 if(path==='/'){
   html=html.replaceAll('href="/join"><span lang="en">Community</span>','href="/community"><span lang="en">Community</span>');
   html=html.replace('href="#club"','href="/university-club"');
   html=html.replace('><small>© 2026 Algerian Warriors</small>','><div class="footlinks"><a href="/university-club"><span lang="en">AW University Club</span><span lang="ar">نادي AW الجامعي</span></a><a href="https://study.algerianwarriors.com/study"><span lang="en">Discover AW STUDY</span><span lang="ar">اكتشف AW STUDY</span></a></div><small>© 2026 Algerian Warriors</small>');
 }
 if(path==='/about'){
   html=html.replace('href="/#participate"','href="/community"');
 }
 if(path==='/journal'){
   html=metadata(html,'The Warrior’s Journal | Algerian Warriors','An A5, 90-day journal for weekly planning, daily habits and personal development. Cash on delivery in Algeria.');
   html=html.replace('<h1></h1><p id="tag"></p>','<h1>The Warrior’s Journal</h1><p id="tag">Become the person you promised yourself to be.</p>');
   const product={'@context':'https://schema.org','@type':'Product','@id':origin+'/journal#product',name:'The Warrior’s Journal',description:'A 90-day A5 journal for weekly planning, daily habits and progress review.',url:origin+'/journal',brand:{'@type':'Brand',name:'Algerian Warriors'}};
   html=html.replace(/<\/title>/i,'</title><script type="application/ld+json">'+JSON.stringify(product)+'</script>');
 }
 return html;
}
