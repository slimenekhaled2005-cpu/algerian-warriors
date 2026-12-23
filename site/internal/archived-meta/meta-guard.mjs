import {dataset,withMeta} from './meta-tracking.mjs';

export function guardedMeta(handler,getDb,env=process.env,post=fetch){
  const testCode=env.META_TEST_EVENT_CODE;
  if(env.AW_RC051_META_TEST_ENABLED!=='true'||env.VERCEL_ENV!=='preview'||
    !/^aw-warriors-staging-[a-z0-9-]+\.vercel\.app$/.test(env.VERCEL_URL||'')||
    dataset(env)!=='3358892920988117'||!/^TEST\d+$/.test(testCode||''))return handler;
  const testPost=(url,options)=>{
    if(url!=='https://graph.facebook.com/v25.0/3358892920988117/events'||
      options?.method!=='POST'||!(options.body instanceof URLSearchParams)||
      options.body.get('test_event_code')!==testCode)throw Error('RC05.1 test-only destination rejected');
    return post(url,options);
  };
  return withMeta(handler,getDb,env,testPost);
}
