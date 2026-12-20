'use strict';
(() => {
  const config=window.CREW_CLOUD_CONFIG;
  if(!config)return;
  const client=window.CrewSupabaseSDK.createClient(config.url,config.publishableKey);
  const el=id=>document.getElementById(id);
  let user=null;
  let revision=0;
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
  el('auth-mode').addEventListener('change',()=>{
    const signup=el('auth-mode').value==='signup';
    el('auth-password').autocomplete=signup?'new-password':'current-password';
    el('auth-password').minLength=signup?12:6;
    el('auth-submit').textContent=signup?'確認メールを送って登録':'ログイン';
    notice('');
  });
  el('auth-form').addEventListener('submit',async event=>{
    event.preventDefault();const button=el('auth-submit');if(button.disabled)return;
    button.disabled=true;notice('確認しています…');
    try{
      const email=el('auth-email').value.trim();const password=el('auth-password').value;
      const signup=el('auth-mode').value==='signup';
      const result=signup?await client.auth.signUp({email,password,options:{emailRedirectTo:location.origin+'/'}}):await client.auth.signInWithPassword({email,password});
      el('auth-password').value='';
      if(result.error){
        if(result.error.status===429)throw new Error('試行回数の上限に達しました。時間を置いてお試しください。');
        if(result.error.code==='email_address_not_authorized')throw new Error('メール配信の設定準備中です。現在は登録受付を開始していません。');
        throw new Error(signup?'登録できませんでした。メールアドレス・パスワードを確認してください。':'ログインできませんでした。メール認証と入力内容を確認してください。');
      }
      if(signup&&!result.data.session){notice('確認メールを送信しました。メール内で認証後、このURLに戻ってログインしてください。');return;}
      await accountChanged(result.data.user);el('auth-dialog').close();
    }catch(error){notice(error.message);}finally{button.disabled=false;}
  });
  el('auth-signout').addEventListener('click',async()=>{
    const {error}=await client.auth.signOut();if(error){notice('ログアウトできませんでした。再度お試しください。');return;}
    await accountChanged(null);notice('ログアウトしました。');
  });
  client.auth.onAuthStateChange((_event,session)=>{setTimeout(()=>accountChanged(session?.user||null),0);});
})();
