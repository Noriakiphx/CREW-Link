import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile(new URL('../assets/cloud.js',import.meta.url),'utf8');
async function fixture(){
  const elements=new Map();const calls=[];let clock=100000;
  const el=id=>{
    if(!elements.has(id))elements.set(id,{
      value:'',hidden:false,disabled:false,textContent:'',listeners:{},
      addEventListener(type,handler){this.listeners[type]=handler;},
      showModal(){this.open=true;},close(){this.open=false;},
      reportValidity(){return this.value.includes('@');}
    });
    return elements.get(id);
  };
  const responses={signup:{data:{user:{id:'pending-fixture'},session:null},error:null},verify:{data:{user:null,session:null},error:{code:'otp_expired'}},login:{data:{user:null,session:null},error:{code:'invalid_credentials'}},resend:{data:{},error:null}};
  const auth={
    getUser:async()=>({data:{user:null},error:null}),
    onAuthStateChange(){},
    signUp:async input=>{calls.push({operation:'signup',input});return responses.signup;},
    verifyOtp:async input=>{calls.push({operation:'verify',input});return responses.verify;},
    signInWithPassword:async input=>{calls.push({operation:'login',input});return responses.login;},
    resend:async input=>{calls.push({operation:'resend',input});return responses.resend;},
    signOut:async()=>({error:null})
  };
  const query=()=>{
    const q={select(){return q;},eq(){return q;},order(){return Promise.resolve({data:[],error:null});},maybeSingle(){return Promise.resolve({data:null,error:null});},then(resolve,reject){return Promise.resolve({data:[],error:null}).then(resolve,reject);}};
    return q;
  };
  const window={CREW_CLOUD_CONFIG:{url:'https://fixture.supabase.co',publishableKey:'fixture-publishable'},CrewSupabaseSDK:{createClient:()=>({auth,from:query})},dispatchEvent(){}};
  vm.runInNewContext(source,{window,document:{getElementById:el},Date:{now:()=>clock},CustomEvent:class{constructor(type,init){this.type=type;this.detail=init.detail;}},setTimeout});
  await window.CrewCloud.ready;
  el('auth-email').value='fixture@example.invalid';
  return {el,calls,responses,window,advance:ms=>clock+=ms,submit:()=>el('auth-form').listeners.submit({preventDefault(){}}),mode:value=>{el('auth-mode').value=value;el('auth-mode').listeners.change();}};
}

test('unconfirmed signup does not grant a session and clears password',async()=>{
  const f=await fixture();f.mode('signup');f.el('auth-password').value='fixture-password-only';
  await f.submit();
  assert.equal(f.window.CrewCloud.signedIn,false);
  assert.equal(f.el('auth-mode').value,'verify');
  assert.equal(f.el('auth-password').value,'');
  assert.equal(f.el('auth-code').required,true);
  assert.equal(f.calls[0].input.options.emailRedirectTo,'https://crew-link-noriaki.workspace-209066.chatgpt.site/');
});

test('verification rejects malformed or expired codes and requires a real session',async()=>{
  const f=await fixture();f.mode('verify');f.el('auth-code').value='not-a-code';await f.submit();
  assert.equal(f.calls.length,0);
  f.el('auth-code').value='123456';await f.submit();
  assert.equal(f.window.CrewCloud.signedIn,false);
  assert.match(f.el('auth-notice').textContent,/有効期限/);
  assert.equal(f.el('auth-code').value,'');
  f.responses.verify={data:{user:{id:'verified-fixture',email:'fixture@example.invalid'},session:{access_token:'fixture-session'}},error:null};
  f.el('auth-code').value='123456';await f.submit();
  assert.equal(f.window.CrewCloud.signedIn,true);
  assert.equal(f.calls.at(-1).input.type,'email');
});

test('resend observes cooldown without issuing another email request',async()=>{
  const f=await fixture();f.mode('signup');f.el('auth-password').value='fixture-password-only';await f.submit();
  await f.el('auth-resend').listeners.click();assert.equal(f.calls.filter(c=>c.operation==='resend').length,0);
  f.advance(60001);await f.el('auth-resend').listeners.click();
  assert.equal(f.calls.filter(c=>c.operation==='resend').length,1);
  assert.equal(f.calls.at(-1).input.type,'signup');
  await f.el('auth-resend').listeners.click();assert.equal(f.calls.filter(c=>c.operation==='resend').length,1);
});
