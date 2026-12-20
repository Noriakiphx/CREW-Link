'use strict';
(() => {
  const config=window.CREW_CLOUD_CONFIG;
  if(!config)return;
  const client=window.CrewSupabaseSDK.createClient(config.url,config.publishableKey);
  const el=id=>document.getElementById(id);
  let user=null;
  let revision=0;
  let authBusy=false;
  let resendAfter=0;
  const redirectTo='https://crew-link-noriaki.workspace-209066.chatgpt.site/';
  const notice=message=>{el('auth-notice').textContent=message;};
  function authRequired(){el('auth-dialog').showModal();throw new Error('ログインしてから保存してください。');}
  async function currentUser(){const {data,error}=await client.auth.getUser();if(error||!data.user)return null;return data.user;}
  async function accountChanged(nextUser){
    const version=++revision;user=nextUser;
    el('auth-open').textContent=user?'アカウント':'ログイン / 登録';
    el('auth-signout').hidden=!user;
    el('auth-form').hidden=!!user;
    el('auth-account').hidden=!user;
    el('auth-email-display').textContent=user?.email||'';
    const fields={profile:null,saved:[]};
    if(user){
      const [p,s]=await Promise.all([
        client.from('crew_profiles').select('name,role,region,interests,bio').eq('user_id',user.id).maybeSingle(),
        client.from('crew_saved_profiles').select('directory_id').eq('user_id',user.id)
      ]);
      if(version!==revision)return;
      if(p.error||s.error){notice('保存データを取得できませんでした。時間を置いてログインし直してください。');return;}
      fields.profile=p.data;fields.saved=(s.data||[]).map(row=>row.directory_id);
    }
    if(version===revision)window.dispatchEvent(new CustomEvent('crew:account',{detail:{userId:user?.id||null,...fields}}));
  }
  async function boot(){
    try{
      const {data,error}=await client.from('crew_directory').select('id,name,role,region,experience,photo,purpose,bio,tags').eq('is_sample',true).order('id');
      if(error)throw error;
      el('cloud-status').textContent='Supabase接続済み';
      window.dispatchEvent(new CustomEvent('crew:directory',{detail:data}));
      await accountChanged(await currentUser());
    }catch{el('cloud-status').textContent='接続を確認してください';notice('接続できませんでした。時間を置いて再度お試しください。');}
  }
  const ready=boot();
  window.CrewCloud={
    enabled:true,ready,
    get signedIn(){return !!user;},
    async saveProfile(value){
      const owner=await currentUser();if(!owner)return authRequired();
      const clean=Object.fromEntries(['name','role','region','interests','bio'].map(key=>[key,String(value[key]||'').trim()]));
      const {error}=await client.from('crew_profiles').upsert({user_id:owner.id,...clean},{onConflict:'user_id'});
      if(error)throw new Error('プロフィールを保存できませんでした。接続と入力内容を確認してください。');
    },
    async saveFavorite(id,save){
      const owner=await currentUser();if(!owner)return false;
      const result=save?await client.from('crew_saved_profiles').upsert({user_id:owner.id,directory_id:id},{onConflict:'user_id,directory_id'}):await client.from('crew_saved_profiles').delete().eq('user_id',owner.id).eq('directory_id',id);
      if(result.error)throw new Error('気になる人を保存できませんでした。');
      return true;
    },
    async billingState(){
      await ready;
      if(!user)return {ready:false,testMode:true,connectionLabel:'Supabase接続済み・ログインすると履歴を確認できます',memberType:null,customerId:false,subscription:null,policy:null,progress:null,eligible:false,deposit:null,history:[]};
      const {data,error}=await client.functions.invoke('crew-billing',{method:'GET'});
      if(error)throw new Error('お支払い状況を取得できませんでした。ログインと接続を確認してください。');
      return data;
    }
  };
  el('auth-open').addEventListener('click',()=>{notice('');el('auth-dialog').showModal();});
  function updateAuthMode(){
    const mode=el('auth-mode').value;
    const signup=mode==='signup';
    const verify=mode==='verify';
    el('auth-password').autocomplete=signup?'new-password':'current-password';
    el('auth-password').minLength=signup?12:6;
    el('auth-password').required=!verify;
    el('auth-password-label').hidden=verify;
    el('auth-code-label').hidden=!verify;
    el('auth-code').required=verify;
    el('auth-resend').hidden=!verify;
    el('auth-submit').textContent=signup?'確認メールを送って登録':verify?'メールアドレスを確認':'ログイン';
  }
  el('auth-mode').addEventListener('change',()=>{
    el('auth-password').value='';el('auth-code').value='';updateAuthMode();
    notice('');
  });
  el('auth-form').addEventListener('submit',async event=>{
    event.preventDefault();const button=el('auth-submit');if(authBusy)return;
    authBusy=true;button.disabled=true;notice('確認しています…');
    try{
      const email=el('auth-email').value.trim();const password=el('auth-password').value;
      const mode=el('auth-mode').value;
      const signup=mode==='signup';
      const token=el('auth-code').value.trim();
      if(mode==='verify'&&!/^[0-9]{6,10}$/.test(token))throw new Error('メールに記載された確認コードを入力してください。');
      const result=signup?await client.auth.signUp({email,password,options:{emailRedirectTo:redirectTo}}):mode==='verify'?await client.auth.verifyOtp({email,token,type:'email'}):await client.auth.signInWithPassword({email,password});
      if(result.error){
        if(result.error.status===429)throw new Error('試行回数の上限に達しました。時間を置いてお試しください。');
        if(result.error.code==='email_address_not_authorized')throw new Error('メール配信の設定準備中です。現在は登録受付を開始していません。');
        if(mode==='verify')throw new Error('確認コードが無効か、有効期限を過ぎています。最新のメールをご確認ください。');
        if(result.error.code==='email_not_confirmed'){
          el('auth-mode').value='verify';updateAuthMode();
          throw new Error('メール認証が完了していません。確認メールをご確認ください。必要な場合は再送できます。');
        }
        throw new Error(signup?'登録できませんでした。メールアドレス・パスワードを確認してください。':'ログインできませんでした。メール認証と入力内容を確認してください。');
      }
      if(signup&&!result.data.session){
        resendAfter=Date.now()+60000;
        el('auth-mode').value='verify';updateAuthMode();
        notice('確認メールをご確認ください。メール内のリンクを開くか、確認コードが記載されている場合はここに入力してください。届かない場合は迷惑メールフォルダもご確認ください。');return;
      }
      if(!result.data.session||!result.data.user)throw new Error('認証を完了できませんでした。ログインし直してください。');
      await accountChanged(result.data.user);el('auth-dialog').close();
    }catch(error){notice(error.message);}finally{el('auth-password').value='';el('auth-code').value='';authBusy=false;button.disabled=false;}
  });
  el('auth-resend').addEventListener('click',async()=>{
    if(authBusy)return;
    if(!el('auth-email').reportValidity())return;
    const remaining=Math.ceil((resendAfter-Date.now())/1000);
    if(remaining>0){notice(`再送まであと${remaining}秒お待ちください。`);return;}
    authBusy=true;el('auth-resend').disabled=true;notice('確認メールを再送しています…');
    try{
      const {error}=await client.auth.resend({type:'signup',email:el('auth-email').value.trim(),options:{emailRedirectTo:redirectTo}});
      if(error)throw new Error(error.status===429?'時間を置いてから再送してください。':'再送できませんでした。メールアドレスと配信設定をご確認ください。');
      resendAfter=Date.now()+60000;
      notice('送信可能な場合、確認メールが届きます。最新のメールをご確認ください。');
    }catch(error){notice(error.message);}finally{authBusy=false;el('auth-resend').disabled=false;}
  });
  el('auth-signout').addEventListener('click',async()=>{
    const {error}=await client.auth.signOut();if(error){notice('ログアウトできませんでした。再度お試しください。');return;}
    await accountChanged(null);notice('ログアウトしました。');
  });
  client.auth.onAuthStateChange((_event,session)=>{setTimeout(()=>accountChanged(session?.user||null),0);});
})();
