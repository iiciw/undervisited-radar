import{readdirSync as R,readFileSync as F,writeFileSync as W,mkdirSync as M}from'node:fs';
const I=process.env.MAKEFUN_INPUT_DIR??'/input',O=process.env.MAKEFUN_OUTPUT_DIR??'/output',
m=a=>(a=[...a].sort((x,y)=>x-y),a.length%2?a[a.length-1>>1]:(a[a.length/2-1]+a[a.length/2])/2);
function S(g){let d=g.daily_visits,n=d.length,e=d.slice(Math.max(0,n-g.days_since_release)),z=e.length,k=m(e),y=e.map(x=>Math.log1p(Math.min(x,3*Math.max(1,k)))),mx=(z-1)/2,sy=y.reduce((a,b)=>a+b,0),siy=y.reduce((a,b,i)=>a+i*b,0),w=(z**3-z)/12,sl=w?(siy-mx*sy)/w:0,l=(d[n-3]+d[n-2]+d[n-1])/3,gl=Math.max(-.05,Math.min(.25,sl));z<4&&(gl=Math.max(0,gl),gl*=z/4);gl*=.5*Math.min(1,z/6)**3;
let p=gl>1e-6?l*(((1+gl)**30-1)/gl):l*30,s=Math.log(Math.max(1,p)/(1e5-g.visits)),md=m(d.slice(-7)),r=d[n-1]/Math.max(1,md),D=Math.max(...d);
r>3&&(s-=1.5*Math.log(r/3));d.indexOf(D)<=11&&d[n-1]<D*.6&&(s-=1.5);return[s,g.id]}
function K(o){let A=o.games.filter(g=>g.visits<25e3).map(S).sort((a,b)=>b[0]-a[0]),t=A[0]?.[0]??-99;
if(t<-.2)return[];
let d=A.filter(x=>x[0]>-.6).length>=7,r=-.5,C=6;d&&(r=-.7,C=10);
return A.filter(x=>x[0]>=r).slice(0,C).map(x=>x[1])}
// rank under-visited games per input file
M(O,{recursive:true});for(let f of R(I)){let i=f.slice(0,-3),o=JSON.parse(F(I+'/'+f,'utf8'));W(O+'/'+i+'.out',JSON.stringify({ranked:K(o)}))}
