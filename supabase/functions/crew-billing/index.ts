import {createClient} from 'npm:@supabase/supabase-js@2.120.1';

const allowedOrigins=new Set(['https://crew-link-noriaki.workspace-209066.chatgpt.site','http://127.0.0.1:4173','http://localhost:4173']);
Deno.serve(async(req:Request)=>{
  const origin=req.headers.get('origin')||'';
  const cors={
    ...(allowedOrigins.has(origin)?{'Access-Control-Allow-Origin':origin}:{}),
    'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
    'Vary':'Origin',
    'Cache-Control':'no-store',
    'Content-Type':'application/json; charset=utf-8',
    'X-Content-Type-Options':'nosniff'
  };
  const json=(status:number,value:unknown)=>new Response(JSON.stringify(value),{status,headers:cors});
  if(origin&&!allowedOrigins.has(origin))return json(403,{error:'invalid_origin'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(!['GET','POST'].includes(req.method))return json(405,{error:'method_not_allowed'});
  const authorization=req.headers.get('authorization');
  if(!authorization?.startsWith('Bearer '))return json(401,{error:'unauthorized'});
  const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{
    global:{headers:{Authorization:authorization}},
    auth:{persistSession:false,autoRefreshToken:false}
  });
  const {data:{user},error:authError}=await client.auth.getUser(authorization.slice(7));
  if(authError||!user)return json(401,{error:'unauthorized'});
  // Writes remain closed until the Stripe sandbox and complete refund policy are connected.
  // Never use the older demo session or a plan tab as authorization.
  if(req.method==='POST')return json(503,{error:'not_ready',message:'Stripeのテスト接続は準備中です。現在は徴収・返金を実行できません。'});
  const [accountResult,ordersResult]=await Promise.all([
    client.from('crew_billing_accounts').select('member_type,verified_at,subscription_status,period_end,cancel_at_end').eq('user_id',user.id).maybeSingle(),
    client.from('crew_payment_orders').select('id,kind,amount,status,refunded_amount,refund_status,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(100)
  ]);
  if(accountResult.error||ordersResult.error)return json(503,{error:'database_unavailable'});
  const account=accountResult.data;
  const orders=ordersResult.data||[];
  const deposit=orders.find(order=>order.kind==='deposit'&&['paid','refunded'].includes(order.status));
  return json(200,{
    ready:false,testMode:true,connectionLabel:'Supabase接続済み・テスト決済は準備中',
    memberType:account?.verified_at?account.member_type:null,
    customerId:false,
    subscription:account?.subscription_status?{
      status:account.subscription_status,
      periodEnd:account.period_end?Math.floor(Date.parse(account.period_end)/1000):null,
      cancelAtPeriodEnd:account.cancel_at_end
    }:null,
    policy:null,progress:null,eligible:false,
    deposit:deposit?{status:deposit.status,balance:deposit.amount-deposit.refunded_amount,refundStatus:deposit.refund_status}:null,
    history:orders.map(order=>({id:order.id,kind:order.kind,amount:order.amount,status:order.status,createdAt:order.created_at}))
  });
});
