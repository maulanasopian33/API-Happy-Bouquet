const db = require('../models');
const { Op } = db.Sequelize;
const pct = (a,b) => b ? Math.round(1000*a/b)/10 : 0;
const money = amount => 'Rp' + Math.round(amount).toLocaleString('id-ID');
const date = ms => new Date(ms + 7*3600000).toISOString().slice(0,10);
const increment = (map,key) => map.set(key,(map.get(key) || 0)+1);
const sum = (rows,read) => rows.reduce((n,row)=>n+Number(read(row) || 0),0);
const distribution = (rows,read) => {
  const counts = new Map();
  for (const row of rows) increment(counts,read(row) || 'Tidak diketahui');
  return [...counts].map(([name,count])=>({name,count,percentage:pct(count,rows.length)})).sort((a,b)=>b.count-a.count);
};
const eventData = value => {
  try { return typeof value === 'string' ? JSON.parse(value) || {} : value || {}; }
  catch { return {}; }
};

async function summarize(range, kind) {
  const days = range === 'today' ? 1 : range === '30d' ? 30 : 7;
  const today = Date.now();
  const dates = Array.from({length:days},(_,n)=>date(today-(days-n-1)*86400000));
  const start = new Date(dates[0]+'T00:00:00+07:00');
  const logs = await db.AnalyticsLog.findAll({raw:true,
    attributes:['session_id','timestamp','event_type','event_name','event_data','url','referrer','device_type','browser',
      'utm_source','utm_medium','utm_campaign','scroll_depth','duration_seconds'],
    where:{is_bot:false,timestamp:{[Op.between]:[start,new Date(today)]}},order:[['timestamp','ASC']],
  });
  const sessions = new Map();
  for (const row of logs) {
    if (!sessions.has(row.session_id)) sessions.set(row.session_id,{views:0,depth:0,duration:0});
    const session = sessions.get(row.session_id);
    if (row.event_type === 'pageview') {
      session.views++;
      session.first ||= row;
    }
    session.depth = Math.max(session.depth,row.scroll_depth || 0);
    session.duration = Math.max(session.duration,row.duration_seconds || 0);
  }
  const visits = [...sessions.values()].filter(s=>s.views);
  const views = logs.filter(row=>row.event_type==='pageview');
  const bounce = rows => pct(rows.filter(s=>s.views===1).length,rows.length)+'%';
  const duration = visits.length ? Math.round(sum(visits,v=>v.duration)/visits.length)+' detik' : 'Belum ada data';
  if (kind === 'performance') {
    return {
      core_web_vitals:[],page_speeds:[],last_updated:new Date().toISOString(),
      engagement:{avg_dwell_time:duration,bounce_rate:bounce(visits),pages_per_session:visits.length ? (views.length/visits.length).toFixed(1) : '0',
        scroll_distribution:[25,50,75,100].map(n=>({depth:n+'%',percentage:pct(visits.filter(s=>s.depth>=n).length,visits.length)}))},
      cache_efficiency:{hit_ratio:'Belum diukur',total_requests_today:0,cached_responses:0,bypassed_requests:0,driver:'Belum diukur'},
    };
  }
  const orders = await db.PublicOrder.findAll({raw:true,where:{createdAt:{[Op.between]:[start,new Date(today)]}},
    attributes:['status','channel','total_price','paid_amount','payment_status','commerce','items','createdAt']});
  const paid = orders.filter(o=>o.payment_status==='paid' && o.status!=='cancelled');
  const paidSessions = new Set(paid.map(o=>o.commerce?.session).filter(Boolean));
  if (kind === 'traffic') {
    const channels = distribution(visits,s=>{
      try { return s.first.utm_source || new URL(s.first.referrer).hostname; } catch { return 'Langsung'; }
    });
    const paths = new Map(), campaigns = new Map();
    for (const session of visits) {
      const row = session.first;
      const path = row.url.split(/[?#]/)[0];
      if (!paths.has(path)) paths.set(path,[]);
      paths.get(path).push(session);
      if (!row.utm_source) continue;
      const key = JSON.stringify([row.utm_source,row.utm_medium,row.utm_campaign]);
      if (!campaigns.has(key)) campaigns.set(key,{source:row.utm_source,medium:row.utm_medium,campaign:row.utm_campaign,clicks:0,conversions:0});
      const campaign = campaigns.get(key);
      campaign.clicks++;
      if (paidSessions.has(row.session_id)) campaign.conversions++;
    }
    return {
      range,summary:{total_pageviews:views.length,total_sessions:visits.length,total_visitors:visits.length,
        avg_session_duration:duration,overall_bounce_rate:bounce(visits)},
      trend:dates.map(day=>{
        const daily = views.filter(v=>date(+new Date(v.timestamp))===day);
        const count = new Set(daily.map(v=>v.session_id)).size;
        return {date:day,pageviews:daily.length,sessions:count,unique_visitors:count};
      }),channels,devices:distribution(visits,s=>s.first.device_type),browsers:distribution(visits,s=>s.first.browser),
      landing_pages:[...paths].map(([path,rows])=>({path,views:rows.length,bounce_rate:bounce(rows)})).sort((a,b)=>b.views-a.views).slice(0,50),
      utm_campaigns:[...campaigns.values()],
    };
  }

  const productStats = new Map();
  const product = id => {
    if (!productStats.has(id)) productStats.set(id,{id,views:0,cart_adds:0,orders:0});
    return productStats.get(id);
  };
  const funnelSets = Array.from({length:6},()=>new Set());
  const errors = new Map();
  for (const log of logs) {
    const sid = log.session_id;
    const event = eventData(log.event_data);
    if (log.event_type==='pageview') funnelSets[0].add(sid);
    if (log.url.startsWith('/products/') && funnelSets[0].has(sid)) funnelSets[1].add(sid);
    if (log.event_name==='add_to_cart' && funnelSets[1].has(sid)) funnelSets[2].add(sid);
    if (log.url==='/checkout' && funnelSets[2].has(sid)) funnelSets[3].add(sid);
    if (log.event_name==='checkout_error' || log.event_name==='checkout_validation') increment(errors,log.event_name);
    if (!Number.isInteger(event.product_id)) continue;
    if (log.event_name==='product_view') product(event.product_id).views++;
    if (log.event_name==='add_to_cart') product(event.product_id).cart_adds++;
  }
  for (const order of orders) {
    const sid = order.commerce?.session;
    if (sid && funnelSets[3].has(sid)) {
      funnelSets[4].add(sid);
      if (paidSessions.has(sid)) funnelSets[5].add(sid);
    }
  }
  for (const order of paid) {
    for (const id of new Set(order.items.map(i=>i.product_id))) product(id).orders++;
  }
  const products = await db.Product.findAll({raw:true,attributes:['id','name'],where:{id:[...productStats.keys()]}});
  const product_performance = products.map(p=>{
    const stats = productStats.get(p.id);
    return {...stats,name:p.name,conversion_rate:pct(stats.orders,stats.views)+'%'};
  }).sort((a,b)=>b.orders-a.orders || b.views-a.views).slice(0,20);
  const funnel = ['Kunjungan','Produk','Keranjang','Checkout','Pesanan dibuat','Lunas'].map((name,i)=>{
    const count = funnelSets[i].size, prev = funnelSets[Math.max(0,i-1)].size;
    return {name,count,step:i+1,rate_from_prev:pct(count,prev)+'%',drop_off:pct(prev-count,prev)+'%',
      color:['#6366F1','#0EA5E9','#EC4899','#F59E0B','#64748B','#10B981'][i]};
  });
  const channel_distribution = distribution(orders,o=>o.channel).map(({name,count,percentage})=>{
    const rows = orders.filter(o=>o.channel===name);
    const collected = sum(rows,o=>o.paid_amount);
    const refunded = sum(rows,o=>sum((o.commerce?.payments || []).filter(p=>p.type==='refund'),p=>p.amount));
    return {channel:name,count,percentage,revenue:money(collected),received:collected+refunded,refunded,
      ordered:sum(rows.filter(o=>o.status!=='cancelled'),o=>o.total_price),paid:rows.filter(o=>o.payment_status==='paid').length};
  });
  const delays = orders.filter(o=>o.commerce?.payments?.length).map(o=>
    (+new Date(o.commerce.payments[0].at)- +new Date(o.createdAt))/60000);
  return {range,summary:{
    overall_conversion_rate:pct(funnel[5].count,funnel[0].count)+'%',total_conversions:paid.length,
    total_cart_additions:funnel[2].count,cart_abandonment_rate:pct(funnel[2].count-funnel[4].count,funnel[2].count)+'%',
    average_order_value:money(paid.length ? sum(paid,o=>o.total_price)/paid.length : 0),
    cancelled:orders.filter(o=>o.status==='cancelled').length,errors:Object.fromEntries(errors),
    confirmation_minutes:delays.length ? Math.round(sum(delays,v=>v)/delays.length) : null,
    repeat_sessions:distribution(orders.filter(o=>o.commerce?.session),o=>o.commerce.session).filter(s=>s.count>1).length,
  },funnel,channel_distribution,product_performance};
}
module.exports = {summarize};
