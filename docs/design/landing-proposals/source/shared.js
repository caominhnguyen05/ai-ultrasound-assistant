/* Content and behaviour shared by the three mockups. */
const q=new URLSearchParams(location.search), root=document.documentElement;
const U=(id,w=1600)=>`https://images.unsplash.com/photo-${id}?w=${w}&q=80&auto=format&fit=crop`;
const PH={probe:'1691933880096-4046bc9e2fa0',console:'1691933880037-ce9d151ab922',doctor:'1691935052741-c8ce0a1ef543',keys:'1691933880082-8ca234497bf4',gel:'1691933880591-562bb3f56374',room:'1706065264583-55f1a8549769',chambers:'1530026454774-50cce722a1fb',heart:'1618939304347-e91b1f33d2ab',hall:'1629410484397-a4dcd74088a0',coat:'1625134673337-519d4d10b313',laptop:'1576091160550-2173dba999ef'};
document.querySelectorAll('img[data-ph]').forEach(i=>{i.src=U(PH[i.dataset.ph],i.dataset.w||1600)});
const LOGO='<svg viewBox="0 0 32 32" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 4 4.5 24.5a23 23 0 0 0 23 0z"/><path d="M8.5 19h4l2-4.5 3 8 2-3.5h4"/></svg>';
document.querySelectorAll('[data-logo]').forEach(e=>e.innerHTML=LOGO+'<span>Trợ lý báo cáo siêu âm tim</span>');
const NAME=q.get('name')||'Nguyễn Lan Anh';
document.querySelectorAll('[data-name]').forEach(e=>e.textContent=NAME);
const COPY={
 does:[['Ghi đúng điều bạn nói','Mỗi giá trị trên phiếu đều nghe lại được đúng câu bạn đã đọc.'],['Báo chỗ chưa chắc','Thiếu đơn vị hoặc nghe chưa rõ, ô đó được đánh dấu “Cần xác nhận”.'],['Để bạn quyết định','Bạn sửa được mọi ô. Phiếu chỉ được tạo khi bạn bấm “Hoàn tất & tải DOCX”.']],
 doesnt:[['Không chẩn đoán','Ứng dụng không tự thêm kết luận hay đề nghị.'],['Không đoán giá trị thiếu','Mục bạn không nhắc tới sẽ để trống, không ghi là bình thường.'],['Không ký thay','Phần chữ ký trên phiếu luôn để trống cho bác sĩ.']],
 faq:[['Tôi lấy tài khoản ở đâu?','Người quản lý dự án tạo tài khoản và gửi cho bạn. Ứng dụng không có mục tự đăng ký.'],['Có dùng được cho người bệnh thật không?','Không. Đây là bản thử nghiệm, chưa được thẩm định lâm sàng. Chỉ nhập dữ liệu giả lập.'],['Nếu ứng dụng nghe sai thì sao?','Bạn nghe lại câu đã đọc, sửa trực tiếp trên phiếu hoặc loại lượt ghi âm đó. Hãy kiểm tra từng số trước khi hoàn tất.'],['Tôi đọc sai một số, có phải ghi lại từ đầu không?','Không. Đọc lại chỉ số đó, giá trị mới nhất được dùng và ứng dụng báo rằng số đã thay đổi.'],['Tôi cần thiết bị gì?','Máy tính có micro và trình duyệt Chrome. Mỗi lượt ghi âm dài tối đa 60 giây.']]};
const pairs=a=>a.map(([t,d])=>`<li><h3>${t}</h3><p>${d}</p></li>`).join('');
document.querySelectorAll('[data-copy]').forEach(e=>{const k=e.dataset.copy;e.innerHTML=k==='faq'?COPY.faq.map(([t,d])=>`<details><summary>${t}</summary><p>${d}</p></details>`).join(''):pairs(COPY[k])});
const setAuth=v=>{root.dataset.auth=v;document.querySelectorAll('.mock button').forEach(b=>b.setAttribute('aria-pressed',b.value===v))};
const page=document.body.dataset.page;
document.body.insertAdjacentHTML('beforeend',`<div class="mock" role="group" aria-label="Điều khiển mockup">${['a','b','c'].map(p=>`<a href="${p}.html"${p===page?' aria-current="page"':''}>Mẫu ${p.toUpperCase()}</a>`).join('')}<i></i><button value="out">Chưa đăng nhập</button><button value="in">Đã đăng nhập</button></div>`);
document.querySelectorAll('.mock button').forEach(b=>b.onclick=()=>{setAuth(b.value);scrollTo({top:0})});
setAuth(q.get('auth')==='in'?'in':'out'); if(q.has('shot'))root.classList.add('shot');
document.querySelectorAll('a[href="#login"]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();setAuth('in');scrollTo({top:0,behavior:'smooth'})}));
/* Rails: drag with the mouse, buttons, arrow keys */
document.querySelectorAll('.rail').forEach(r=>{let x=null,s=0;r.tabIndex=0;
 r.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'){x=e.clientX;s=r.scrollLeft}});
 addEventListener('pointermove',e=>{if(x!==null){if(Math.abs(e.clientX-x)>4)r.classList.add('drag');r.scrollLeft=s-(e.clientX-x)}});
 addEventListener('pointerup',()=>{if(x===null)return;x=null;const c=[...r.children],t=r.scrollLeft;r.classList.remove('drag');const n=c.reduce((a,b)=>Math.abs(b.offsetLeft-c[0].offsetLeft-t)<Math.abs(a.offsetLeft-c[0].offsetLeft-t)?b:a);r.scrollTo({left:n.offsetLeft-c[0].offsetLeft,behavior:'smooth'})});
 const step=d=>{const c=r.children;r.scrollBy({left:d*(c[1].offsetLeft-c[0].offsetLeft),behavior:'smooth'})};
 document.querySelectorAll(`[data-rail="${r.id}"]`).forEach(b=>b.onclick=()=>step(+b.value));
 r.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();step(e.key==='ArrowRight'?1:-1)}})});
/* Progress 0..1 of a tall section with a sticky child */
const progress=el=>{const b=el.getBoundingClientRect();return Math.min(1,Math.max(0,-b.top/(b.height-innerHeight)))};
const onScroll=f=>{let t=0;const g=()=>{if(!t)t=requestAnimationFrame(()=>{t=0;f()})};addEventListener('scroll',g,{passive:true});addEventListener('resize',g);f()};
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
