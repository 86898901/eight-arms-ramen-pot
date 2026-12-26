import {deflateSync} from 'node:zlib'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

// Supersampled scan conversion. Paints receive coordinates in picture space.
const S=3,N=1024*S, pixels=new Uint32Array(N*N), PI=Math.PI
const {cos,sin,sqrt,abs,hypot}=Math
const ink=0x33172a, deep=0x541b2b, gold=0xffb435, light=0xffefaf, milk=0xfff6d9, red=0xe93625
function mix(a,b,t){
 if(t<=0)return a
 if(t>=1)return b
 return (((a>>16)*(1-t)+(b>>16)*t)<<16)|((((a>>8)&255)*(1-t)+((b>>8)&255)*t)<<8)|((a&255)*(1-t)+(b&255)*t)
}
function ramp(t,c){t=Math.max(0,Math.min(.99999,t))*(c.length-1);let i=t|0;return mix(c[i],c[i+1],t-i)}
const V=(y,h,...c)=>(u,v)=>ramp((v-y)/h,c)
const H=(x,w,...c)=>(u,v)=>ramp((u-x)/w,c)
const G=(x,y,r,...c)=>(u,v)=>ramp(hypot(u-x,v-y)/r,c)
let matrix=[1,0,0,1,0,0],opacity=1
function at(x,y,r,k,f,ky=k){
 const m=matrix,[a,b,c,d,e,g]=m,C=cos(r),s=sin(r)
 matrix=[k*(a*C+c*s),k*(b*C+d*s),ky*(c*C-a*s),ky*(d*C-b*s),e+a*x+c*y,g+b*x+d*y]
 f();matrix=m
}
function fade(t,f){let o=opacity;opacity*=t;f();opacity=o}
function fill(p,color){
 const [a,b,c,d,e,f]=matrix,D=1/(a*d-b*c), rows=[]
 let lo=N,hi=0
 for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
 let x=(a*p[j]+c*p[j+1]+e)*S,y=(b*p[j]+d*p[j+1]+f)*S,
 X=(a*p[i]+c*p[i+1]+e)*S,Y=(b*p[i]+d*p[i+1]+f)*S
 if(Y<y){[x,X]=[X,x];[y,Y]=[Y,y]}
 let l=Math.max(0,Math.ceil(y-.5)),h=Math.min(N,Math.ceil(Y-.5))
 if(l>=h)continue
 lo=Math.min(lo,l);hi=Math.max(hi,h)
 let dx=(X-x)/(Y-y)
 for(let v=l;v<h;v++)(rows[v]??=[]).push(x+dx*(v+.5-y))
 }
 for(let y=lo;y<hi;y++){
 let q=rows[y];if(!q)continue
 if(q.length>2)q.sort((a,b)=>a-b)
 else if(q[0]>q[1])q.reverse()
 for(let j=0;j<q.length;j+=2){
 let l=Math.max(0,Math.ceil(q[j]-.5)),h=Math.min(N,Math.ceil(q[j+1]-.5)),v=(y+.5)/S-f
 for(let x=l;x<h;x++){
 let u=(x+.5)/S-e,i=y*N+x,C=typeof color==='number'?color:color((d*u-c*v)*D,(a*v-b*u)*D)
 pixels[i]=opacity===1?C:mix(pixels[i],C,opacity)
 }
 }
 }
}
function path(s){
 if(typeof s!=='string')return s
 const z=s.match(/[CQ]|-?[\d.]+/g),p=[]
 for(let i=0;i<z.length;){
 let m=z[i++]
 if(m==='C'||m==='Q'){
 let x=p.at(-2),y=p.at(-1),a=+z[i++],b=+z[i++],c=+z[i++],d=+z[i++],e=c,f=d
 if(m==='C'){e=+z[i++];f=+z[i++]}
 else {c=(2*a+e)/3;d=(2*b+f)/3;a=(2*a+x)/3;b=(2*b+y)/3}
 for(let l=1;l<=30;l++){
 let t=l/30,u=1-t
 p.push(u*u*u*x+3*u*u*t*a+3*u*t*t*c+t*t*t*e,u*u*u*y+3*u*u*t*b+3*u*t*t*d+t*t*t*f)
 }
 }else p.push(+m,+z[i++])
 }
 return p
}
function ellipse(x,y,w,h=w){
 let p=[],n=Math.max(20,Math.ceil(8*sqrt(Math.max(w,h))))
 for(let i=0;i<n;i++){let a=i*2*PI/n;p.push(x+w*cos(a),y+h*sin(a))}
 return p
}
function E(x,y,w,h,c,o=0,b=ink){if(o)fill(ellipse(x,y,w+o,h+o),b);fill(ellipse(x,y,w,h),c)}
function dot(x,y,r,c){E(x,y,r,r,c)}
function R(x,y,w,h,c){fill([x,y,x+w,y,x+w,y+h,x,y+h],c)}
function L(s,w,c=ink,closed=false){
 let p=path(s),a=[],b=[]
 for(let i=0;i<p.length;i+=2){
 let j=i?i-2:closed?p.length-2:i,k=i+2<p.length?i+2:closed?0:i
 let x=p[k]-p[j],y=p[k+1]-p[j+1],r=w/2/(hypot(x,y)||1)
 a.push(p[i]-y*r,p[i+1]+x*r);b.unshift(p[i]+y*r,p[i+1]-x*r)
 }
 if(closed){a.push(...a.slice(0,2));b.unshift(...b.slice(-2))}
 fill(a.concat(b),c)
 if(!closed){dot(p[0],p[1],w/2,c);dot(p.at(-2),p.at(-1),w/2,c)}
}
function P(s,c,w=0,b=ink){let p=path(s);fill(p,c);if(w)L(p,w,b,true)}
function line(s,w,c,o=0,b=ink){if(o)L(s,w+2*o,b);L(s,w,c)}
function star(x,y,r,c=light){at(x,y,0,r,()=>P('0 -1 Q.08 -.12 .8 0 Q.08 .1 0 1 Q-.09 .1 -.8 0 Q-.09 -.1 0 -1',c))}

// The shop at dusk
R(0,0,1024,1024,V(0,760,0x17162a,0x332039,0x904032,0x362134))
for(let i=0;i<18;i++)R(i*62,0,5,780,0x28192b)
dot(512,427,432,ink)
dot(512,427,417,G(512,470,440,0xffeb89,0xffbc42,0xf77a31,0x923039))
for(let i=-5;i<=5;i++){
 let h=sqrt(415**2-(74*i)**2)
 R(508+74*i,427-h,8,2*h,0xb94828)
}
for(let y of [208,230,399,574]){
 let h=sqrt(415**2-(y-427)**2)
 R(512-h,y,h*2,9,0xcb5227)
}
for(let x of [20,979])R(x,0,24,730,0x1b1425)
R(0,539,1024,24,ink)
R(0,540,1024,5,0xe47132)
for(let x=0;x<1050;x+=132){
 at(x+55,0,(512-x)*.00015,1,()=>{
 let y=99+abs(x-460)*.115
 P([-64,-20,64,-20,64,y-12,44,y,-43,y,-64,y-10],V(0,y,0x16182c,0x214052,0x286268),7)
 L([-56,y-17,51,y-17],4,0xbf8b56)
 for(let j=-2;j<=2;j++)for(let r of [18,11,5])L([j*28-r,y-27,j*28,y-27-r,j*28+r,y-27],2,0x508082)
 })
}
function lantern(x,y,angle){
 at(x,y,angle,1,()=>{
 
 R(-5,-220,10,140,ink)
 R(-47,-119,94,239,ink)
 for(let i=-4;i<=4;i++)L([0,124,i*4,168-abs(i)*3],5,0xd33c27)
 dot(0,128,11,gold)
 E(0,0,79,105,G(0,4,99,0xfff797,0xffb629,0xf2441a,0x9c1931),7)
 for(let j=-5;j<=5;j++){
 let y=j*17,w=78*sqrt(1-(y/105)**2)
 L(`${-w} ${y} Q0 ${y+13} ${w} ${y}`,3,0xd9561f)
 }
 for(let j of [-1,1]){R(-42,j*109-3,84,6,0xd78a42);L([-55,86*j,55,86*j],6,deep)}
 // rice flower
 for(let j=0;j<5;j++)at(0,4,2*PI*j/5,1,()=>E(0,-22,12,19,0x912135))
 dot(0,4,10,light)
 })
}
for(let m of [1,-1])at(m===1?0:1024,0,0,m,()=>{
 for(let i=0;i<2;i++)at(166+i*69,125,.05-i*.12,1,()=>{
 R(-32,0,64,151,ink);R(-27,4,54,141,V(4,150,0xb65729,0xffbc53))
 dot(0,14,5,ink)
 for(let y of [35,58,81,104])L([-12,y,11,y-3],7,0x8a3928)
 })
 lantern(59,132,-.11)
},1)
// Dishes and bottles on the pass
for(let x of [16,940,1004,276,730]){
 R(x-24,632,48,98,ink);R(x-14,591,28,56,ink);R(x-18,594,36,19,0xb84725)
 R(x-18,647,36,60,0xd6904b);R(x-11,617,6,21,gold)
}
R(0,732,1024,292,V(732,292,0xf89336,0xffbd56,0xe6712f,0x7b3028))
R(0,726,1024,11,ink)
for(let y of [761,824,927,1003]){
 R(0,y,1024,6,0x93332a);R(0,y+6,1024,3,gold)
 for(let i=0;i<15;i++){
 let x=(i*173+y)%1050
 E(x,y-10-i*11%(y===761?15:45),10+i*4,1+i%3,0xcb582a)
 }
}
const armColor=0xf63824,shadow=0xb71937
function arm(s,w,cups=[]){
 let p=path(s)
 L(p,w+15,ink)
 L(p,w,shadow)
 at(0,-w*.106,0,1,()=>L(p,w*.79,armColor))
 at(0,-w*.214,0,1,()=>L(p,w*.53,0xff5631))
 at(0,-w*.335,0,1,()=>L(p,w*.235,0xff7840))
 for(let [x,y,r,a] of cups)at(x,y,a||0,r,()=>{
 E(0,0,1,.7,0xffbc84,.22,0x9c1b36);E(0,0,.52,.34,0xe85344)
 })
}
arm('410 553 C332 544 250 456 248 378 C243 318 183 357 206 280',66,[[225,373,10,1],[239,408,12,1],[256,441,12,.96]])
arm('620 533 C708 526 769 452 770 376 C770 328 837 335 823 277',67,[[788,382,10,1.7],[778,416,12,1.96],[762,451,12,2.1]])
arm('411 544 C301 513 276 608 113 550',80,[[281,582,13,-.4],[244,595,13,-.25],[203,600,12,0]])
arm('620 555 C737 523 781 614 921 549',80,[[749,583,13,.37],[788,595,13,.19],[829,595,12,-.05]])
E(516,575,193,131,V(505,190,shadow,0xe22325,0x991632),8)
// Short white wrap jacket
P('375 566 Q514 621 653 560 L700 728 331 730',V(570,160,0x21334b,0x256073),9)
P('392 576 L523 669 486 687 365 606',0x58a19b,6)
P('640 576 L435 728 389 728 611 565',0x58a19b,7)
for(let y of [664,702])dot(573,y,8,ink)

// Headband tails and the chef
at(505,381,-.09,1,()=>{
 P('147 -104 Q197 -252 313 -239 Q273 -217 267 -175 Q255 -128 147 -104',V(-245,147,milk,0xffcb79,0xbf6746),9)
 P('163 -109 Q273 -168 324 -65 L263 -77 Q218 -65 163 -109',V(-140,70,milk,0xffbc70),8)
 L('178 -116 Q227 -145 253 -191',5,0xc16b47)
 L('208 -107 Q235 -116 271 -94',5,0xc16b47)
 E(183,-118,32,31,milk,7)
 E(0,-5,214,224,G(-43,-122,347,0xffa043,0xff4821,0xe62427,0x9d1235),10)
 P('-204 25 C-238 119 -136 209 -7 214 C130 220 238 120 202 29 Q151 132 0 134 Q-143 134 -204 25',0xe92b28)
 L('-194 52 Q-149 187 3 191 Q144 189 192 63',9,0xc31d33)
 L('-167 -130 Q-84 -258 77 -205',9,0xffb344)
 E(-79,-193,31,9,0xffc465)
 E(-126,-175,10,6,0xffdb86)
 P('-214 -47 Q0 -119 213 -48 L209 -18 Q0 -71 -207 -20',0xc42028)
 P('-215 -42 Q-223 -86 -185 -144 Q0 -202 187 -144 Q222 -90 215 -42 Q0 -106 -215 -42',H(-217,434,0xe7a066,milk,0xffffff,milk,0xeda45a),9)
 L('-209 -76 Q-165 -97 -123 -98',5,0xe3985e)
 L('139 -110 Q180 -105 204 -88',5,0xe3985e)
 dot(0,-120,37,0xe12825)
 for(let m of [-1,1])at(0,0,0,m,()=>{
 E(90,29,55,57,milk,8)
 E(79,34,31,42,ink)
 E(79,52,19,15,0x723037)
 dot(68,20,10,0xffffff);dot(89,39,5,0xffffff)
 P('23 6 Q17 -7 35 -15 Q109 -51 159 -41 Q129 -11 45 13 Q27 16 23 6',ink)
 E(143,88,37,17,0xff7150)
 for(let i=0;i<3;i++)L([120+i*15,94,128+i*15,81],5,0xbc2239)
 for(let [x,y,r] of [[163,37,6],[183,18,8],[170,4,4]])dot(x,y,r,0xff9456)
 },1)
 // Puckered snout
 E(-3,126,67,52,0xb71932)
 E(-5,110,64,52,G(-16,88,74,0xff9961,0xff6440,0xdb2332),7)
 E(-10,109,35,30,ink)
 E(-11,125,21,9,0xf76950)
 L('-42 86 Q-25 66 3 74',7,0xffcb81)
 P('172 -24 C172 -24 139 5 148 24 C161 47 190 25 181 5',0x92eeec,5)
 dot(158,14,5,milk)
})
// Chopsticks and spice shaker
for(let j of [0,1]){
 let p=[85,286+j*14,312,199+j*37]
 line(p,10,0xffbd50,4)
 L([277,212+j*33,310,200+j*37],10,0xa52325)
}
arm('208 290 Q176 279 197 251 Q212 231 230 250',42)
at(852,261,-.69,1,()=>{
 R(-51,-87,102,162,ink);R(-43,-79,86,146,H(-43,86,0xa94322,0xffc24a,0xc03c1f))
 R(-43,-73,86,31,deep)
 for(let x=-31;x<=32;x+=15)R(x,-70,4,22,0xf27b32)
 R(-53,40,106,38,ink);R(-46,46,92,26,0xf4d690)
 for(let x=-34;x<=34;x+=17)dot(x,65,5,deep)
 E(12,0,25,27,milk)
 at(12,5,0,.88,()=>P('-5 13 Q-27 -1 7 -26 Q2 -10 17 -7 Q22 13 -5 13',red))
})
arm('805 290 Q774 264 806 239 Q823 223 840 248',43)
for(let i=0;i<19;i++)at(870+(i*31%83),323+i*6,.9+i,1,()=>E(0,0,4,8,light,1.7,deep))
for(let p of ['135 198 146 222','103 220 121 235','959 255 982 242','960 282 990 284'])line(p,7,light,3)
function steam(x,y,k){
 at(x,y,0,k,()=>{
 fade(.8,()=>P('0 0 C-72 -64 64 -80 -5 -171 C92 -96 -40 -68 0 0',milk))
 fade(.69,()=>P('34 -5 C9 -48 78 -66 43 -105 C103 -63 40 -45 34 -5',light))
 })
}
function scallion(x,y,a,k=1){
 at(x,y,a,k,()=>{E(0,4,13,9,0x136045,2);E(0,0,13,9,0xa3d732,2,0x315032);E(0,0,7,4,0x49752d)})
}
function bowl(x,y,k,hero=false){
 at(x,y,0,k,()=>{
 const glaze=hero?H(-213,426,0x20757c,0x16405b,0x12253e,0x165169,0x38a698):H(-213,426,0xb04e36,0xffda93,milk,0xef9a55)
 P('-101 143 L-92 182 Q0 216 92 182 L101 143',glaze,10)
 P('-213 0 Q-184 170 0 174 Q186 170 213 0',glaze,11)
 L('-189 58 Q0 158 189 58',10,hero?gold:deep)
 for(let i=-3;i<=3;i++)at(i*39,132-i*i*3.5,-i*.15,1,()=>{
 for(let r of [7,14,21])L(`${-r} 13 Q0 ${13-2*r} ${r} 13`,3,hero?0x64b2ab:0xce4128)
 })
 E(0,0,214,79,milk,9)
 E(0,0,199,64,0x992827)
 E(0,7,195,53,V(-36,94,0xce4223,0xffad1e,0xed5b15))
 for(let i=-8;i<9;i++){let xx=i*20;dot(xx,36-(xx*xx/1200),6-i%3,0xffde50)}
 for(let i of [-1,1])at(i*116,-41,i*.32,1,()=>{
 R(-41,-87,82,114,ink);R(-36,-82,72,102,0x16403f)
 for(let j=0;j<5;j++)L([-26+j*13,-73,-26+j*13,-46+j%2*11],4,0x37624c)
 })
 for(let j=0;j<6;j++){
 let t=-25+j*13
 line(`-110 ${t} C-45 ${t+40} -40 ${t-47} 22 ${t-7} Q60 ${t+17} 113 ${t-9}`,9,0xffdc60,2,0xaa4718)
 }
 at(-100,-22,-.58,1,()=>{
 E(0,0,63,78,V(-65,145,milk,0xfffbdc,0xffce7e),6)
 dot(-3,11,42,0xee6915);dot(1,6,36,0xffa10c)
 E(-9,-13,13,6,light);dot(8,-19,4,milk)
 })
 at(108,-24,.39,1,()=>{
 E(0,0,71,53,0xa33222,5);E(0,-6,65,47,0xffb770)
 let p=[]
 for(let j=0;j<90;j++){let a=j*.15;p.push(j*.65*cos(a),j*.44*sin(a)-5)}
 L(p,11,0xc9552b)
 })
 for(let i=0;i<9;i++)scallion((i*23%65)-34,-63+i*4,i*2,.96)
 at(55,9,.25,1,()=>{
 let p=[],s=[]
 for(let i=0;i<120;i++){let a=i*PI/60,r=40+3*cos(12*a);p.push(r*cos(a),r*sin(a));s.push(.23*i*cos(a*2),.23*i*sin(a*2))}
 P(p,milk,4,deep);L(s,7,0xf56776)
 })
 for(let [u,v] of [[116,25],[139,18],[-55,37]])scallion(u,v,-.5,.7)
 L('-202 26 Q0 148 202 26',7,hero?0x65bfbb:0xde4124)
 })
}
steam(34,420,.75);steam(976,426,.66)
bowl(127,448,.56);bowl(895,448,.56)
for(let j=0;j<6;j++){
 let x=87+j*9
 line(`${x+10} ${272-j*3} C${x-14} ${278-j*3} ${x+13} 313 ${x} 349 C${x-12} 383 ${x+32} 403 ${x+8} 449`,7,j%2?0xffdf54:light,1.7,0x9b431d)
}
for(let x of [45,164,854,977])star(x,357+(x%47),15)

// Prep board
P('28 773 270 757 311 874 3 891',deep,8)
P('34 753 262 744 312 853 4 871',H(0,312,0xe88138,0xffce72,0xe79742),8)
for(let i=0;i<4;i++)line([4,775+18*i,129,789+10*i],13,i%2?0xaac734:0x409541,3)
for(let i=0;i<12;i++)scallion(153+i*37%109,781+i*17%61,.7*i,1.14)
arm('409 622 C316 632 343 720 266 701 Q223 688 230 649',76,[[333,704,11,-.78],[302,720,11,-.14],[269,719,11,.3]])
at(200,673,-.36,1,()=>{
 line([0,0,118,0],29,deep,6)
 dot(102,0,6,gold)
 P('6 -21 9 52 Q-46 74 -171 49 L-168 -22',V(-23,95,0xfff2be,0x9ac0c0,0x497188),7)
 P('-166 32 Q-67 54 5 34 L6 49 Q-60 67 -166 46',milk)
 dot(-145,-3,8,ink)
 P('-112 -17 -80 -17 -118 34 -149 30',0xd7e3ca)
})
arm('264 675 Q239 686 224 658 Q211 630 236 621',43)
for(let p of ['52 598 67 620','91 588 93 610','16 628 38 638'])line(p,7,light,3)
scallion(157,610,.6);scallion(194,580,-.6,.8)

// Stock pot
const steel=H(810,237,0x29334a,0x57777b,0xffc069,0xa04d36,0x462637)
E(929,877,148,35,ink)

P('808 726 1034 726 1034 856 Q890 894 821 846',steel,10)
E(929,726,124,39,milk,8)
E(929,726,113,29,0x803429)
E(928,733,109,21,0xff9d27)
L('813 767 Q909 814 1041 769',6,ink)
line('834 793 Q761 763 784 813 L829 823',16,0x795045,6)
dot(846,811,9,ink)
arm('635 621 C717 619 703 697 766 676 Q803 665 801 626',67,[[704,676,10,.79],[733,693,11,.12],[764,691,10,-.24]])
line([755,577,918,706],16,0xf3ce84,5)
line([744,567,839,642],26,0x793630,5)
arm('778 646 Q760 613 787 597 Q808 584 819 609',42)
P('866 685 Q878 753 974 699 L967 682',steel,7)
E(920,686,54,17,0xffaa28,6)
steam(936,668,.68)
for(let [x,y,r] of [[995,692,10],[978,653,7],[875,654,7]])dot(x,y,r,gold)

for(let x of [847,885,925,968,1009]){
 P([x-16,881,x-4,853,x+2,864,x+10,847,x+18,881],0xff621b)
 P([x-8,881,x,864,x+10,881],gold)
}
R(891,881,133,8,ink)
// Service bell
E(802,957,143,28,0x81302b)
E(811,931,113,35,ink)
E(811,918,109,30,0x96442a,6)
E(811,910,102,23,ink)
P('722 909 Q727 823 812 824 Q892 826 900 909 Q822 944 722 909',G(774,846,126,light,gold,0xc34a17,0xff9726),8)
L('731 889 Q799 922 891 889',5,0x983320)
L('752 875 Q761 854 785 849',9,milk)
L('842 837 Q880 852 890 899',6,light)
R(802,801,20,28,ink);E(812,808,29,10,gold,6)
arm('615 718 C685 833 711 704 778 733 Q830 752 809 781',58,[[690,780,10,-.26],[719,765,9,-.49],[749,753,9,-.2]])
for(let p of ['851 782 872 752','861 805 904 788','760 797 728 787'])line(p,8,light,3)
star(910,854,22)
E(454,991,290,30,0x7c2a28)
arm('420 718 C301 692 369 827 245 886 C138 939 232 1020 361 955',83,[[298,876,14,-.89],[265,908,13,-.6],[230,935,10,-1.12]])
steam(376,740,1.04);steam(490,737,.8);steam(604,745,1.06)
bowl(481,797,1,true)
// A curled tip bracing the dish
arm('266 967 Q317 984 337 941 Q346 923 330 907',49,[[309,949,8,-.85],[317,929,7,-1.5]])
L('264 950 Q281 956 295 952',5,0xffba73)
L('212 908 Q222 889 248 879',7,0xffae5e)
L('377 602 Q395 596 409 599',6,0xffb265)
L('646 598 Q665 599 677 612',6,0xffb265)
L('728 737 Q755 720 771 724',5,0xffae5e)
for(let [x,y] of [[199,247],[805,239],[228,626],[782,610]]){
 L([x-6,y+9,x,y,x+6,y-4],5,0xffba73)
}
star(286,797,22,milk);star(656,815,15,milk)

// Warm bounce from the lanterns, with cooler shadows at the counter edges
for(let y=0;y<N;y++)for(let x=0;x<N;x++){
 const u=Math.min(x,N-x)/S,v=y/S,i=y*N+x
 const d=((u-58)**2+(v-133)**2)/45000
 const t=Math.max(0,1-d)
 const glow=.29*t*t+.09*Math.max(0,1-((u-116)**2+(v-415)**2)/54000)**2
 const edge=Math.max(0,1-u/220)**2
 pixels[i]=mix(mix(pixels[i],0xff971c,glow),0x331331,edge*(.07+.21*(v/1024)**3))
}

// Box resolve and PNG with adaptive row filters
function word(n){let b=Buffer.alloc(4);b.writeUInt32BE(n>>>0);return b}
function chunk(name,data){
 let b=Buffer.concat([Buffer.from(name),data]),crc=-1
 for(let v of b){crc^=v;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
 return Buffer.concat([word(data.length),b,word(~crc)])
}
function png(size){
 let scale=N/size,W=size*3,prev=Buffer.alloc(W),rows=[]
 for(let y=0;y<size;y++){
 let row=Buffer.alloc(W)
 for(let x=0;x<size;x++){
 let r=0,g=0,b=0
 for(let j=0;j<scale;j++)for(let i=0;i<scale;i++){
 let c=pixels[(y*scale+j)*N+x*scale+i];r+=c>>16;g+=(c>>8)&255;b+=c&255
 }
 row[3*x]=Math.round(r/scale**2);row[3*x+1]=Math.round(g/scale**2);row[3*x+2]=Math.round(b/scale**2)
 }
 let best,score=Infinity
 for(let mode of [1,2,4]){
 let q=Buffer.alloc(W+1),sum=0;q[0]=mode
 for(let i=0;i<W;i++){
 let a=row[i-3]||0,b=prev[i],c=prev[i-3]||0,A=abs(b-c),B=abs(a-c),C=abs(a+b-2*c)
 q[i+1]=row[i]-(mode===1?a:mode===2?b:A<=B&&A<=C?a:B<=C?b:c)
 sum+=Math.min(q[i+1],256-q[i+1])
 }
 if(sum<score){score=sum;best=q}
 }
 rows.push(best);prev=row
 }
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([word(size),word(size),Buffer.from([8,2,0,0,0])])),chunk('IDAT',deflateSync(Buffer.concat(rows),{level:9})),chunk('IEND',Buffer.alloc(0))])
}
const dir=process.env.OUTPUT_DIR||'/output'
mkdirSync(dir,{recursive:true})
writeFileSync(join(dir,'entry.png'),png(1024))
