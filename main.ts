import{readdirSync as R,readFileSync as F,writeFileSync as W,mkdirSync as M}from'node:fs';import{join as J}from'node:path';
const I=process.env.MAKEFUN_INPUT_DIR??'/input',O=process.env.MAKEFUN_OUTPUT_DIR??'/output',
m=(a,n=a.length)=>(a=[...a].sort((x,y)=>x-y),n?n%2?a[n-1>>1]:(a[n/2-1]+a[n/2])/2:0),
v=a=>a.length?a.reduce((x,y)=>x+y)/a.length:0,
c=(x,l,h)=>Math.max(l,Math.min(h,x));
function q(g){let d=g.daily_visits,n=d.length,z=d.filter(x=>x>0).length,e=d.slice(Math.max(0,n-g.days_since_release)),k=m(e),y=e.map(x=>Math.log1p(Math.min(x,3*Math.max(1,k)))),mx=(e.length-1)/2,my=v(y),u=0,w=0,D=Math.max(...d);
for(let i=0;i<e.length;i++){u+=(i-mx)*(y[i]-my);w+=(i-mx)**2}
return{id:g.id,visits:g.visits,nz:z,meanL3:v(d.slice(-3)),medL7:m(d.slice(-7)),last:d[n-1],maxD:D,maxPos:d.indexOf(D),gSlope:w?u/w:0,need:1e5-g.visits}}
function G(f){let l=f.meanL3,g=c(f.gSlope,-.05,.25);f.nz<4&&(g=Math.max(0,g));g*=Math.min(1,f.nz/6)**3;f.nz<4&&(g*=f.nz/4);g*=.5;
let p=g>1e-6?l*(((1+g)**30-1)/g):l*30,s=Math.log(Math.max(1,p)/f.need),r=f.last/Math.max(1,f.medL7);
r>3&&(s-=1.5*Math.log(r/3));f.maxPos<=11&&f.last<f.maxD*.6&&(s-=1.5);return s}
function K(o){let a=o.games,n=a.length?a[0].daily_visits.length:14,h=n>>1,P=Array(n).fill(0),E=Array(n).fill(0),N=0;
for(let g of a){g.daily_visits.forEach((x,i)=>P[i]+=x);if(g.visits>=25e3){N++;g.daily_visits.forEach((x,i)=>E[i]+=x)}}
let A=v(P.slice(h))/Math.max(1,v(P.slice(0,h))),D=N?v(E.slice(h))/Math.max(1,v(E.slice(0,h))):1,
S=a.filter(g=>g.visits<25e3).map(q).map(f=>({id:f.id,s:G(f)})).sort((x,y)=>y.s-x.s||(x.id<y.id?-1:x.id>y.id?1:0)),t=S[0]?.s??-99,k='normal';
n<14||(A<1.07&&D<.97&&t<-.2?k='none':A>=1.28?k='viral':A<1.2&&(k='quiet'));if(k=='none')return[];
let d=S.filter(x=>x.s>-.6).length>=7,r=-.5,C=k=='quiet'?4:k=='viral'?10:6;d&&(r=-.7,C=10);
return S.filter(x=>x.s>=r).slice(0,C).map(x=>x.id)}
M(O,{recursive:true});for(let f of R(I))if(f.endsWith('.in')){let i=f.slice(0,-3),o=JSON.parse(F(J(I,f),'utf8'));W(J(O,i+'.out'),JSON.stringify({ranked:K(o)})+'\n')}
