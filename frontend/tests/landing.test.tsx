import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { getSession, pathname } = vi.hoisted(() => ({ getSession: vi.fn(), pathname: vi.fn(() => "/") }));
vi.mock("@/lib/auth/auth0", () => ({ auth0: { getSession } }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname() }));

import { CaseWalk } from "@/components/landing/case-walk";
import { FAQ } from "@/components/landing/content-sections";
import { EndCopy } from "@/components/landing/end-section";
import { Gallery } from "@/components/landing/gallery";
import { HeroCopy } from "@/components/landing/hero-copy";
import { HERO_PHOTOS, HeroSlideshow, SLIDE_MS } from "@/components/landing/hero-slideshow";
import { LandingHeader } from "@/components/landing/landing-header";
import { Principles } from "@/components/landing/principles";
import { getViewer } from "@/components/landing/viewer";
import { AppChrome } from "@/components/layout/app-chrome";

const GUEST = { signedIn: false } as const;
const LOGIN = "/auth/login?returnTo=/sessions";

let reducedMotion = false;
beforeEach(() => {
  reducedMotion = false;
  vi.stubEnv("AUTH_PROVIDER", "auth0");
  vi.stubGlobal("matchMedia", () => ({ matches: reducedMotion, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("a visitor sees the title, the subtitle and the sign-in button", () => {
  render(<HeroCopy viewer={GUEST} />);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Đọc kết quả siêu âm, phiếu tự điền.");
  expect(screen.getByText("Bạn đọc thành tiếng trong lúc siêu âm tim. Ứng dụng ghi lại từng số, điền vào phiếu và chờ bạn kiểm tra.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Đăng nhập" })).toHaveAttribute("href", LOGIN);
});

it("a signed-in doctor is greeted by name and can start a session", () => {
  render(<HeroCopy viewer={{ signedIn: true, name: "Nguyễn Lan Anh" }} />);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Xin chào, Nguyễn Lan Anh");
  expect(screen.getByRole("link", { name: "Tạo phiên mới" })).toHaveAttribute("href", "/sessions/new");
  expect(screen.queryByRole("link", { name: "Đăng nhập" })).toBeNull();
});

it("an admin is led to the admin pages, never to exam sessions", () => {
  const viewer = { signedIn: true, name: "Quản Trị", admin: true } as const;
  render(<><LandingHeader viewer={viewer} /><HeroCopy viewer={viewer} /><EndCopy viewer={viewer} /></>);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Xin chào, Quản Trị");
  expect(screen.getByText("Quản lý tài khoản bác sĩ và xem số liệu sử dụng.")).toBeInTheDocument();
  expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Quản lý ứng dụng");
  const links = screen.getAllByRole("link", { name: "Vào trang quản trị" });
  expect(links.map((a) => a.getAttribute("href"))).toEqual(["/admin", "/admin"]);
  expect(screen.getByRole("link", { name: "Vào ứng dụng" })).toHaveAttribute("href", "/admin");
  expect(screen.queryByText(/phiên mới/i)).toBeNull();
});

it("greets without a dangling comma when no name is known", () => {
  render(<HeroCopy viewer={{ signedIn: true }} />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Xin chào");
});

it("the header offers sign-in, or the app when signed in", () => {
  const { unmount } = render(<LandingHeader viewer={GUEST} />);
  expect(screen.getByRole("link", { name: "Đăng nhập" })).toHaveAttribute("href", LOGIN);
  unmount();
  render(<LandingHeader viewer={{ signedIn: true, name: "A" }} />);
  expect(screen.getByRole("link", { name: "Vào ứng dụng" })).toHaveAttribute("href", "/sessions");
});

it("the landing header links its logo to the page itself and names the walk section", () => {
  render(<LandingHeader viewer={GUEST} />);
  expect(screen.getByRole("link", { name: "Trợ lý báo cáo siêu âm tim" })).toHaveAttribute("href", "/");
  expect(screen.getByRole("link", { name: "Một ca khám" })).toHaveAttribute("href", "#ca-kham");
});

it("the header stays on screen and becomes a dark floating box once the page is scrolled", () => {
  const scrollTo = (y: number) => { vi.stubGlobal("scrollY", y); fireEvent.scroll(window); };
  render(<LandingHeader viewer={GUEST} />);
  const header = screen.getByRole("banner");
  const box = header.firstElementChild!;
  expect(header).toHaveClass("fixed");
  expect(box).not.toHaveClass("bg-landing-ink");
  scrollTo(400);
  expect(box).toHaveClass("bg-landing-ink", "rounded-[10px]");
  scrollTo(0);
  expect(box).not.toHaveClass("bg-landing-ink");
});

it("the closing section keeps the prototype notice next to its button", () => {
  render(<EndCopy viewer={GUEST} />);
  expect(screen.getByRole("link", { name: "Đăng nhập" })).toHaveAttribute("href", LOGIN);
  expect(screen.getByText(/chưa được thẩm định lâm sàng. Chỉ dùng dữ liệu giả lập/)).toBeInTheDocument();
});

it("landing buttons keep the app's button shape in white", () => {
  render(<HeroCopy viewer={GUEST} />);
  const classes = screen.getByRole("link", { name: "Đăng nhập" }).className.split(" ");
  expect(classes).toEqual(expect.arrayContaining(["h-10", "rounded-[6px]", "font-semibold", "bg-white"]));
  expect(classes).not.toContain("bg-action");
  expect(classes).not.toContain("text-white");
});

it("reads the viewer from the Auth0 session, with the same name as the account menu", async () => {
  getSession.mockResolvedValue(null);
  expect(await getViewer()).toEqual({ signedIn: false });
  getSession.mockResolvedValue({ user: { name: "lananh@example.com", nickname: "lananh", email: "lananh@example.com" } });
  expect(await getViewer()).toEqual({ signedIn: true, name: "lananh" });
  const accessToken = `h.${btoa(JSON.stringify({ permissions: ["manage:accounts"] }))}.s`;
  getSession.mockResolvedValue({ user: { email: "qt@example.com" }, tokenSet: { accessToken } });
  expect(await getViewer()).toEqual({ signedIn: true, name: "qt", admin: true });
});

it("without login (local development) the viewer is signed in and no session is read", async () => {
  vi.stubEnv("AUTH_PROVIDER", "disabled");
  vi.stubEnv("NODE_ENV", "development");
  expect(await getViewer()).toEqual({ signedIn: true });
  expect(getSession).not.toHaveBeenCalled();
});

const thumbs = () => within(screen.getByRole("group", { name: "Chọn ảnh nền" })).getAllByRole("button");
const current = () => thumbs().findIndex((b) => b.getAttribute("aria-pressed") === "true");
const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms));
/** next/image reports a load only after the picture is decoded (a promise), hence the async act. */
async function renderSlideshow({ loaded = true } = {}) {
  vi.useFakeTimers();
  const { container } = render(<HeroSlideshow><p>copy</p></HeroSlideshow>);
  if (loaded) {
    const load = () => act(async () => container.querySelectorAll("[data-slot=hero-photo]").forEach((img) => fireEvent.load(img)));
    await load(); // the first photo
    await load(); // the others, asked for after it
  }
}

it("moves to the next photo every 3 seconds, raises its thumbnail and wraps around", async () => {
  await renderSlideshow();
  expect(SLIDE_MS).toBe(3000);
  expect(current()).toBe(0);
  tick(2999);
  expect(current()).toBe(0);
  tick(1);
  expect(current()).toBe(1);
  for (let i = 1; i < HERO_PHOTOS.length; i++) tick(3000); // one act per photo, so React renders each
  expect(current()).toBe(0);
});

it("a click picks a photo and restarts the 3 seconds", async () => {
  await renderSlideshow();
  tick(2000);
  fireEvent.click(thumbs()[2]);
  expect(current()).toBe(2);
  tick(2999);
  expect(current()).toBe(2);
  tick(1);
  expect(current()).toBe(3);
});

it("pauses while the pointer is on the thumbnails", async () => {
  await renderSlideshow();
  const group = screen.getByRole("group", { name: "Chọn ảnh nền" });
  fireEvent.pointerEnter(group);
  for (let i = 0; i < 3; i++) tick(3000);
  expect(current()).toBe(0);
  fireEvent.pointerLeave(group);
  tick(3000);
  expect(current()).toBe(1);
});

it("does not move by itself when reduced motion is requested", async () => {
  reducedMotion = true;
  await renderSlideshow();
  for (let i = 0; i < 3; i++) tick(3000);
  expect(current()).toBe(0);
});

it("waits on the current photo until the next one has loaded", async () => {
  await renderSlideshow({ loaded: false });
  for (let i = 0; i < 3; i++) tick(3000);
  expect(current()).toBe(0);
});

it("the walk keeps the approved steps and pictures of mockup B, in order", () => {
  const { container } = render(<CaseWalk />);
  const items = [...container.querySelectorAll("h2, img")].map((e) => e.getAttribute("alt") ?? e.textContent);
  expect(items).toEqual([
    "Tạo phiên", "Chuẩn bị đầu dò với gel siêu âm", "Lịch sử phiên trong ứng dụng",
    "Nhấn Space và đọc", "Tay bác sĩ trên bàn điều khiển máy siêu âm", "Màn hình đang ghi âm",
    "Kiểm tra từng số", "Bảng thông số đã điền", "Mô hình cắt ngang các buồng tim",
    "Phần đánh giá cấu trúc và chức năng tim",
    "Hoàn tất và tải DOCX", "Phiếu kết quả siêu âm tim dạng DOCX",
  ]);
  expect(screen.getByText("Nhập tên và mã người bệnh giả lập. Mỗi ca siêu âm là một phiên riêng.")).toBeInTheDocument();
  expect(container.querySelector("section")).toHaveAttribute("id", "ca-kham");
});

it("scrolling down moves the walk sideways, from its first item to its last", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true })); // wide screen
  vi.stubGlobal("requestAnimationFrame", (f: () => void) => { f(); return 0; });
  vi.stubGlobal("innerHeight", 800);
  const { container } = render(<CaseWalk />);
  const section = container.querySelector("section")!;
  const track = container.querySelector<HTMLElement>("[data-slot=walk-track]")!;
  Object.defineProperty(track, "offsetWidth", { value: 5000 });
  Object.defineProperty(track.parentElement!, "clientWidth", { value: 1500 });
  const scrollTo = (top: number) => {
    section.getBoundingClientRect = () => ({ top, height: 4800 }) as DOMRect;
    fireEvent.scroll(window);
  };
  scrollTo(100);
  expect(track.style.transform).toBe("translate3d(0px, 0, 0)");
  scrollTo(-2000);
  expect(track.style.transform).toBe("translate3d(-1750px, 0, 0)");
  scrollTo(-9000);
  expect(track.style.transform).toBe("translate3d(-3500px, 0, 0)");
  expect(section.style.getPropertyValue("--walk-progress")).toBe("1");
});

it("on a narrow screen the walk is a plain sideways scroller", () => {
  const { container } = render(<CaseWalk />); // matchMedia: no match
  fireEvent.scroll(window);
  expect(container.querySelector<HTMLElement>("[data-slot=walk-track]")!.style.transform).toBe("");
});

it("lists the principles and the questions", () => {
  render(<><Principles /><FAQ /></>);
  for (const name of ["Bác sĩ là người quyết định cuối cùng", "Không chẩn đoán", "Trước khi bắt đầu"]) {
    expect(screen.getByRole("heading", { name })).toBeInTheDocument();
  }
  expect(screen.getByText("Có dùng được cho người bệnh thật không?")).toBeInTheDocument();
  expect(screen.queryByText(/Khi siêu âm, mắt bạn/)).toBeNull();
});

it("the sample sheet lets a visitor confirm a missing unit", () => {
  render(<Principles />);
  expect(screen.getByText("Cần xác nhận")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Xác nhận mm" }));
  expect(screen.queryByText("Cần xác nhận")).toBeNull();
  expect(screen.queryByRole("button", { name: "Xác nhận mm" })).toBeNull();
});

it("the sample sheet marks a corrected value as typed by hand", () => {
  render(<Principles />);
  const input = screen.getByRole("textbox", { name: "LA" });
  const type = (value: string) => fireEvent.change(input, { target: { value } });
  type("43 mm");
  expect(input).toHaveValue("43");
  expect(screen.getByText("Nhập tay")).toBeInTheDocument();
  type("");
  expect(screen.getAllByText("Chưa ghi nhận")).toHaveLength(2); // this one and PASP
  type("41");
  expect(screen.queryByText("Nhập tay")).toBeNull();
});

it("the gallery keeps the approved pictures and captions, in order", () => {
  render(<Gallery />);
  expect(screen.getByRole("heading", { name: "Từ đầu dò đến phiếu kết quả" })).toBeInTheDocument();
  expect(screen.getByText("Kéo ngang để xem một ca đi qua ứng dụng.")).toBeInTheDocument();
  expect(screen.getAllByRole("figure").map((f) => f.textContent)).toEqual([
    "Đo trên máy như thường lệ", "Ghi âm từng câu ngắn", "Mắt không rời màn hình siêu âm",
    "Thông số được điền theo lời đọc", "Đánh giá van và buồng tim", "Đủ các mục của phiếu siêu âm tim",
    "Mở lại phiên cũ bất cứ lúc nào",
  ]);
  expect(screen.getByRole("button", { name: "Ảnh trước" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Ảnh sau" })).toBeInTheDocument();
});

it("the app header is not shown on the landing page only", () => {
  const { unmount } = render(<AppChrome><p>app header</p></AppChrome>);
  expect(screen.queryByText("app header")).toBeNull();
  unmount();
  pathname.mockReturnValue("/sessions");
  render(<AppChrome><p>app header</p></AppChrome>);
  expect(screen.getByText("app header")).toBeInTheDocument();
});
