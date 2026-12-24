const r=require('rsshub');
r.init({CACHE_TYPE:'memory'});
r.request('/v2ex/post/1263369').then(x=>{
 if(!x.item?.length)throw Error('没有回复');
 console.log('本次只统计回复数，不保存个人信息');
 console.log(x.title,x.item.length);process.exit(0)
}).catch(e=>{console.error(String(e));process.exit(1)})
