// Mockup only: draws the sections before and after, and the A/B/C switcher.
const P="../../../frontend/public/landing/",main=document.querySelector("main"),here=location.pathname.split("/").pop();
main.insertAdjacentHTML("beforebegin",`<div class="bar" aria-hidden="true"><b>Trợ lý báo cáo siêu âm tim</b><span><i>Một ca khám</i><i>Nguyên tắc</i><i>Hỏi đáp</i><i>Đăng nhập</i></span></div><section class="ctx-top"><h2 class="display">Từ đầu dò đến phiếu kết quả</h2><div><img class="p" src="${P}console.jpg" alt=""><img class="s" src="${P}recording.webp" alt=""><img class="p" src="${P}doctor.jpg" alt=""></div></section>`);
main.insertAdjacentHTML("afterend",`<section class="ctx-faq"><h2 class="display">Trước khi bắt đầu</h2><p>Tôi lấy tài khoản ở đâu?</p><p>Có dùng được cho người bệnh thật không?</p><p>Nếu ứng dụng nghe sai thì sao?</p></section>
<nav class="mock" aria-label="Chọn mẫu">${[["a","A: Ranh giới"],["b","B: Tờ phiếu"],["c","C: Đường quét"]].map(([f,n])=>`<a href="${f}.html"${here===f+".html"?" aria-current=page":""}>${n}</a>`).join("")}</nav>`);
if(location.search.includes("shot"))document.documentElement.classList.add("shot");
else addEventListener("load",()=>main.scrollIntoView());
