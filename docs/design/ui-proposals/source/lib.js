const P={name:'Nguyễn Văn An',code:'BN-GL-0142',dob:'12/03/1968',sex:'Nam',date:'22/12/2026',ind:'Khó thở khi gắng sức',ref:'BS. Trần Thu Hà'};
const U=[
 {n:4,live:1,d:'0:07'},
 {n:3,t:'14:07',d:'0:21',x:'Buồng tim, nhĩ trái giãn nhẹ. Van hai lá hở nhẹ. Van động mạch chủ bình thường.',f:['Buồng tim','Van hai lá','Van ĐMC']},
 {n:2,t:'14:06',d:'0:24',x:'LVIDd 52 mm, LVIDs 38 mm, EF 52%, FS 27%. <mark>LA 41 mm</mark>, Ao 30.',f:['LVIDd','LVIDs','LVEF','FS','LA','Ao']},
 {n:1,t:'14:05',d:'0:18',x:'Siêu âm tim qua thành ngực, 2D, M-mode và Doppler. Chất lượng hình ảnh tốt. Nhịp tim 72 lần trên phút.',f:['Kiểu khảo sát','Chất lượng','Nhịp tim']}];
// s: voice | manual | check | none
const M=[
 ['LVIDd','Đường kính thất trái cuối tâm trương','52','mm','voice',2],
 ['LVIDs','Đường kính thất trái cuối tâm thu','38','mm','voice',2],
 ['LVEF','Phân suất tống máu thất trái','52','%','voice',2],
 ['FS','Phân suất co ngắn sợi cơ','27','%','voice',2],
 ['LA','Đường kính nhĩ trái','41','mm','voice',2],
 ['Ao','Đường kính gốc động mạch chủ','30','mm','check',2],
 ['RV','Đường kính thất phải','24','mm','manual',0],
 ['Vmax ĐMC','Vận tốc tối đa qua van động mạch chủ','','m/s','none',0],
 ['PASP','Áp lực động mạch phổi ước tính','','mmHg','none',0]];
const S=[['I','Người bệnh',''],['II','Kỹ thuật','4/4'],['III','Số đo','7/11'],['IV','Cấu trúc','3/6'],['V','Kết luận','0/2'],['VI','Bác sĩ','']];
const H=[
 ['22/12/2026','Nguyễn Văn An','BN-GL-0142',4,'Nháp','14:08'],
 ['22/12/2026','Lê Thị Bích Ngọc','BN-GL-0141',6,'Đã xuất','13:42'],
 ['22/12/2026','Phạm Quốc Huy','BN-GL-0140',5,'Đã sửa sau khi xuất','11:15'],
 ['21/12/2026','Trần Minh Châu','BN-GL-0139',3,'Đã xuất','16:50'],
 ['21/12/2026','Đỗ Hải Yến','BN-GL-0138',7,'Đã xuất','15:21'],
 ['21/12/2026','Vũ Đức Thắng','BN-GL-0137',4,'Đã xuất','10:04'],
 ['20/12/2026','Hoàng Kim Oanh','BN-GL-0136',2,'Nháp','17:33'],
 ['20/12/2026','Bùi Gia Khánh','BN-GL-0135',5,'Đã xuất','09:47']];
const I=(p,s=18,f)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="${f?'currentColor':'none'}" stroke="${f?'none':'currentColor'}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ic={
 mic:s=>I('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',s),
 stop:s=>I('<rect x="6" y="6" width="12" height="12" rx="2"/>',s,1),
 play:s=>I('<path d="M8 5l11 7-11 7z"/>',s,1),
 pen:s=>I('<path d="M4 20l1-4L16 5l3 3L8 19z"/>',s),
 warn:s=>I('<path d="M12 4l9 16H3z M12 10v4M12 17v.1"/>',s),
 check:s=>I('<path d="M5 12l5 5 9-10"/>',s),
 search:s=>I('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',s),
 down:s=>I('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',s),
 plus:s=>I('<path d="M12 5v14M5 12h14"/>',s),
 list:s=>I('<path d="M4 7h16M4 12h16M4 17h10"/>',s),
 trash:s=>I('<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>',s)};
const logo=(s,c='currentColor')=>`<svg width="${s}" height="${s}" viewBox="0 0 32 32" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4 4.5 24.5a23 23 0 0 0 23 0z"/><path d="M8.5 19h4l2-4.5 3 8 2-3.5h4"/></svg>`;
function wave(n,seed,h,w=3,g=2,upto=1,dim=.28){let r=seed*7919,o='';for(let i=0;i<n;i++){r=(r*16807+11)%2147483647;const e=.35+.65*Math.abs(Math.sin(i*.21+seed)*Math.cos(i*.067+seed*2));const v=Math.max(2,(.25+.75*(r%1000)/1000)*e*h);o+=`<rect x="${i*(w+g)}" y="${(h-v)/2}" width="${w}" height="${v}" rx="${w/2}" opacity="${i/n<=upto?1:dim}"/>`}return `<svg class="wv" width="${n*(w+g)}" height="${h}" fill="currentColor">${o}</svg>`}
const hist=new URLSearchParams(location.search).get('v')==='h';
const src=(s,u)=>({voice:`${ic.play(11)} Lượt #${u}`,manual:`${ic.pen(13)} Nhập tay`,check:`${ic.warn(14)} Cần xác nhận`,none:'Chưa ghi nhận'})[s];
const T='Trợ lý báo cáo siêu âm tim';
