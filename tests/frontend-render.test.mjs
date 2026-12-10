import "./tsx-hook.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
const { default: WorkspaceShell } =
  await import("../src/components/layout/WorkspaceShell.tsx");
const { default: ProfileForm } =
  await import("../src/components/ProfileForm.tsx");
const { default: MemberDataTable } =
  await import("../src/components/MemberDataTable.tsx");
const { default: PendingRegistrations } =
  await import("../src/features/members/PendingRegistrations.tsx");
const { default: MemberProfileDialog } =
  await import("../src/features/members/MemberProfileDialog.tsx");
const { default: ManagementDashboard } =
  await import("../src/components/ManagementDashboard.tsx");
const { default: QuickSearch } = await import("../src/components/QuickSearch.tsx");
const { default: PublicShell } = await import("../src/components/PublicShell.tsx");
const { default: DateInput, parseDateInput } = await import("../src/components/ui/DateInput.tsx");
const { defaultSchemas, profileVisibleFields } = await import("../src/lib/registration.ts");
const noop = () => {},
  waiting = { children: 2, youth: 0, congregation: 1 };
const member = (n) => ({
  id: `PH${String(n).padStart(5, "0")}`,
  name: `Huynh đệ ${n}`,
  group: "children",
  birthday: "2014-02-12",
  joined: "2026-01-10",
  phone: "0901234567",
  email: "",
  address: "Tân Hạnh",
  area: "Tân Hạnh",
  team: 1,
  avatar: "",
  referrer: "",
  registrationStatus: "approved",
  profileData: {
    name: `Huynh đệ ${n}`,
    birthday: "2014-02-12",
    gender: "Nam",
    address: "Tân Hạnh",
    team: "1",
  },
});
test("Public, Manager, Admin and Dev navigation preserves access-specific controls", () => {
  for (const role of [null, "manager", "admin", "dev"]) {
    const markup = render(
      h(
        WorkspaceShell,
        {
          page: "overview",
          group: "children",
          heading: "Đăng ký thông tin",
          staff: role ? { id: "staff", username: "staff", role } : null,
          waiting,
          onNavigate: noop,
          onLogout: noop,
        },
        h("p", null, "Content"),
      ),
    );
    assert.match(markup, /aria-label="Đăng ký thông tin"/);
    assert.equal(markup.includes('aria-label="Tìm kiếm nhanh"'), !!role);
    assert.equal(markup.includes('app-shell sidebar-collapsed'), !role);
    assert.equal(markup.includes('aria-label="Tổng quan"'), !!role);
    assert.equal(markup.includes('aria-label="Chúng thiếu nhi"'), !!role);
    assert.equal(
      markup.includes('aria-label="Quản lý tài khoản"'),
      role === "dev",
    );
    assert.equal(markup.includes('aria-label="Tài khoản staff"'), !!role);
    assert.match(markup, /id="main-content"/);
  }
});
test("Public forms remove retired fields and hide child occupations and referrals", () => {
  for (const group of ["children", "youth", "congregation"]) {
    const markup = render(
      h(ProfileForm, {
        schema: defaultSchemas[group],
        publicForm: true,
        initial: { occupation: "Không" },
        onSave: async () => {},
      }),
    );
    assert.match(markup, /Gửi thông tin đăng ký/);
    assert.doesNotMatch(markup, /type="date"/);
    assert.match(markup, /placeholder="Ngày"/);
    assert.match(markup, /placeholder="Tháng"/);
    assert.match(markup, /placeholder="Năm"/);
    assert.doesNotMatch(markup, /Quê quán|Nơi công tác|Trường học/);
    if(group==='children'){
      assert.doesNotMatch(markup,/Nghề nghiệp|Người giới thiệu|HĐ chăm sóc/);
      assert.match(markup,/Lớp/);assert.match(markup,/value="12"/);assert.match(markup,/value="Không"/);
    }
    for (const field of defaultSchemas[group].fields.filter((f) => f.staffOnly))
      assert.doesNotMatch(markup, new RegExp(`id="[^\"]*-${field.key}"`));
    assert.equal(markup.includes('type="password"'), false);
    assert.equal(markup.includes('value="Khác"'), group!=='children');
  }
});
test("Typed dates preserve ISO storage and reject impossible calendar dates", () => {
  for (const [text, iso] of [
    ['29/02/2024', '2024-02-29'], ['15082000', '2000-08-15'],
    ['1/1/2000', '2000-01-01'], ['31/02/2000', ''], ['29/02/2023', ''],
    ['00/01/2000', ''], ['01/13/2000', ''], ['15/08/20', ''], ['', ''],
  ]) assert.equal(parseDateInput(text), iso, text);
  const markup = render(h(DateInput, {value: '2000-08-15', onChange: noop, required: true}));
  assert.match(markup, /type="text"/);
  assert.match(markup, /inputMode="numeric"/);
  for (const part of ["15", "08", "2000"]) assert.ok(markup.includes(`value="${part}"`));
  assert.equal((markup.match(/class="date-separator"/g)||[]).length,2);
});
test("Detailed sheet paginates to 25 rows, preserves selection, sorting, export and read-only Manager", () => {
  const members = Array.from({ length: 30 }, (_, i) => member(i + 1));
  for (const canEdit of [false, true]) {
    const markup = render(
      h(MemberDataTable, {
        members,
        schema: defaultSchemas.children,
        canEdit,
        onOpen: noop,
      }),
    );
    assert.equal((markup.match(/aria-label="Chọn Huynh đệ/g) || []).length, 25);
    assert.equal(
      (markup.match(/aria-label="Chỉnh sửa Huynh đệ/g) || []).length,
      canEdit ? 25 : 0,
    );
    assert.doesNotMatch(markup,/Nghề nghiệp|Người giới thiệu|Quê quán|Nơi công tác/);
    assert.match(markup,/HĐ chăm sóc/);assert.match(markup,/Lớp/);
    assert.match(markup, /Tùy chỉnh bảng/);
    assert.match(markup, /Xuất Excel/);
    assert.match(markup, /title="Phóng to bảng toàn màn hình"/);
    assert.match(markup, /aria-pressed="false"/);
    assert.match(markup, /role="separator"/);
    assert.match(markup, /aria-sort="ascending"/);
    assert.match(markup, /Số dòng mỗi trang/);
  }
});
test("Pending review and member details preserve Admin actions and Manager view-only", () => {
  const m = {
    ...member(1),
    registrationStatus: "pending",
    submittedAt: "2026-10-01T12:00:00Z",
  };
  for (const canEdit of [false, true]) {
    const pending = render(
      h(PendingRegistrations, {
        members: [m],
        registrationMatches: new Map([[m.id, [{member: member(2), reason: "Trùng họ tên, trùng ngày sinh"}]]]),
        canApprove: canEdit,
        saving: new Set(),
        rejecting: null,
        onView: noop,
        onApprove: noop,
        onRejectRequest: noop,
        onReject: noop,
        onRefresh: noop,
      }),
    );
    assert.match(pending, /aria-label="Xem hồ sơ/);
    assert.match(pending, /Có thể trùng hồ sơ/);
    assert.equal(pending.includes('aria-label="Duyệt đăng ký'), canEdit);
    assert.equal(pending.includes('aria-label="Từ chối đăng ký'), canEdit);
    const detail = render(
      h(MemberProfileDialog, {
        member: m,
        schema: defaultSchemas.children,
        editing: false,
        canEdit,
        approving: false,
        onClose: noop,
        onEdit: noop,
        onApprove: noop,
        onSave: async () => {},
      }),
    );
    assert.match(detail, /<dialog/);
    assert.match(detail, /<dl class="detail-grid"/);
    assert.equal(detail.includes("Chỉnh sửa thông tin"), canEdit);
    assert.equal(detail.includes("Xóa hồ sơ"),canEdit);
    assert.equal(detail.includes("Duyệt đăng ký"), canEdit);
  }
});
test("Management opens with records and defers charts to statistics mode", () => {
  const markup = render(
    h(ManagementDashboard, {
      members: [member(1), member(2)],
      pending: [],
      schemas: defaultSchemas,
      scope: "children",
      canEdit: false,
      onOpen: noop,
      pendingPanel: () => null,
      lastUpdated: "2026-10-01T00:00:00Z",
      onRefresh: async () => {},
    }),
  );
  assert.doesNotMatch(markup, /Phân bố theo Tổ/);
  assert.doesNotMatch(markup, /Đăng ký theo tháng/);
  assert.match(markup, /Chế độ quản lý/);
  assert.match(markup, /Chờ duyệt/);
  assert.match(markup, /Thống kê/);
  assert.match(markup, /Xuất Excel/);
  assert.doesNotMatch(markup, /Tổng hợp/);
  assert.match(markup, /Bảng dữ liệu/);
  assert.match(markup, /Hồ sơ đã duyệt<\/span><strong>2<\/strong>/);
  assert.equal(markup.includes('aria-label="Lọc nhóm"'), false);
});
test("Overview keeps working filters and member table alongside the two summary charts", () => {
  const markup = render(
    h(ManagementDashboard, {
      members: [member(1), member(2)],
      pending: [],
      schemas: defaultSchemas,
      canEdit: false,
      onOpen: noop,
      pendingPanel: () => null,
      lastUpdated: "2026-10-01T00:00:00Z",
      onRefresh: async () => {},
    }),
  );
  for (const label of ['Hồ sơ đã duyệt','Đăng ký chờ duyệt','Cơ cấu 3 chúng','Chúng thiếu nhi','Chúng thanh niên','Đạo tràng']) assert.ok(markup.includes(label), label);
  assert.match(markup, /Không có phiếu chờ duyệt/);
  for (const control of ['Bộ lọc tổng quan','Lọc công việc','Xuất Excel','Thống kê theo tổ','Lọc độ tuổi tổng quan','0–14 tuổi','15–40 tuổi','41–100 tuổi']) assert.ok(markup.includes(control), control);
  assert.doesNotMatch(markup, /Tổ × Chúng|Phân công cho HĐ chăm sóc|Địa chỉ \(mới\) × Chúng/);
});

test("Guided intake starts with only basic information and exposes no premature submit or group choice", async () => {
  const { default: RegistrationIntake } =
    await import("../src/features/registration/RegistrationIntake.tsx");
  const markup = render(h(RegistrationIntake));
  assert.match(markup, /Thông tin cơ bản/);
  assert.match(markup, /autoComplete="bday-day"/);
  assert.match(markup, /autoComplete="bday-month"/);
  assert.match(markup, /autoComplete="bday-year"/);
  assert.match(markup, /Tiếp tục/);
  assert.doesNotMatch(markup, /Gửi phiếu đăng ký/);
  assert.doesNotMatch(markup, /Chọn nhóm sinh hoạt/);
  assert.doesNotMatch(markup, /Địa chỉ \(cũ\)/);
});

test('Member profile displays stored core columns when profileData is incomplete', () => {
 const m={...member(1),name:'Hồ sơ dữ liệu cũ',birthday:'2001-03-04',phone:'0909876543',address:'Tân Phong',avatar:'/api/avatars/example.webp',team:2,profileData:{dharmaName:'Tâm An'}};
 const markup=render(h(MemberProfileDialog,{member:m,schema:defaultSchemas.youth,editing:false,canEdit:false,approving:false,onClose:noop,onEdit:noop,onApprove:noop,onSave:async()=>{}}));
 for(const expected of ['<h3>Hồ sơ dữ liệu cũ</h3>','<dd>04/03/2001</dd>','<dd>0909876543</dd>','<dd>Tân Phong</dd>','<dd>Tổ 2</dd>','<dd>Tâm An</dd>'])assert.ok(markup.includes(expected),`Missing profile value: ${expected}`);
});

test('Every group profile shows all configured information including staff fields, zero and linked names', () => {
 for(const group of ['children','youth','congregation']) {
  const schema=defaultSchemas[group];
  const profileData=Object.fromEntries(schema.fields.map(f=>[f.key, f.key==='team'?2:f.key==='birthday'?'2000-03-04':f.key==='status'?['tinh-tan','hoa-dong']:`Thông tin ${f.key}`]));
  profileData.notes='Dòng một\nDòng hai';
  profileData.introducedBy='Người giới thiệu A';
  profileData.caregiver='Huynh đệ chăm sóc B';
  const m={...member(1),group,profileData,references:{introducedBy:{id:'PH2',name:'Tên liên kết cũ'},caregiver:{id:'PH3',name:'Huynh đệ chăm sóc B'}}};
  const markup=render(h(MemberProfileDialog,{member:m,schema,editing:false,canEdit:false,approving:false,onClose:noop,onEdit:noop,onApprove:noop,onSave:async()=>{}}));
  assert.equal((markup.match(/<dt>/g)||[]).length,profileVisibleFields(schema).filter(f=>f.type!=='image'&&!['name','id'].includes(f.key)).length);
  if(group==='children'){assert.doesNotMatch(markup,/Người giới thiệu A|Nghề nghiệp/);}else assert.match(markup,/Người giới thiệu A/);
  assert.match(markup,/Dòng một\nDòng hai/);
  assert.match(markup,/Tinh tấn/);assert.match(markup,/Hòa đồng/);
  if(group==='children'){assert.match(markup,/Thông tin nickname/);assert.doesNotMatch(markup,/Thông tin personality/);assert.match(markup,/Thông tin parentName/);}
  else {assert.match(markup,/Huynh đệ chăm sóc B/);assert.match(markup,/Thông tin position/);}
 }
});

test("Quick search keeps its accessible entry and empty-query guidance", () => {
  const markup = render(h(QuickSearch, {members: [member(1)], onOpen: noop}));
  assert.match(markup, /Tìm tên, pháp danh, mã số hoặc SĐT/);
  assert.match(markup, /Nhập ít nhất 2 ký tự/);
  assert.doesNotMatch(markup, /Đang tìm kiếm|Xem hồ sơ/);
});
test("Public shell preserves home navigation and optional hidden navigation", () => {
  const markup = render(h(PublicShell, null, h("p", null, "Content")));
  assert.match(markup, /Điều hướng chính/);
  assert.match(markup, /id="public-content"/);
  assert.doesNotMatch(render(h(PublicShell, {hideNavigation:true}, "Content")), /Điều hướng chính/);
});

test('Compact profile editor omits fields outside the group and retains separate derived address',()=>{
 for(const group of ['children','youth','congregation']){
  const markup=render(h(ProfileForm,{schema:defaultSchemas[group],compact:true,onSave:async()=>{}}));
  assert.ok(markup.includes('Địa chỉ (cũ)'));
  assert.ok(markup.includes('Địa chỉ (mới)'));
  assert.match(markup,/Ngày bắt đầu tham gia chúng/);
  assert.match(markup,/Vai trò/);
  if(group==='children'){
   assert.doesNotMatch(markup,/Nghề nghiệp|Người giới thiệu/);
   assert.match(markup,/Họ và tên PH/);
  }else assert.doesNotMatch(markup,/Mã số|SĐT PH|Họ và tên PH|Chọn lớp/);
 }
});

test("All three group pages expose scoped team buttons outside the filter popover", () => {
 for(const scope of ['children','youth','congregation']){
  const markup=render(h(ManagementDashboard,{members:[{...member(1),group:scope,team:1,profileData:{...member(1).profileData,team:1}}],pending:[],schemas:defaultSchemas,scope,canEdit:false,onOpen:noop,pendingPanel:()=>null,lastUpdated:'2026-12-09T00:00:00Z',onRefresh:async()=>{}}));
  assert.match(markup,/aria-label="Lọc tổ sinh hoạt"/);
  assert.match(markup,/Tất cả tổ<\/span><b>1<\/b>/);
  assert.match(markup,/Tổ 1<\/span><b>1<\/b>/);
  assert.match(markup,/Bộ lọc khác/);
  assert.doesNotMatch(markup,/aria-label="Điều kiện đang áp dụng"/);
  assert.match(markup,/<select aria-label="Lọc năm đăng ký"/);
  assert.equal(markup.includes('Tổ 4 · Trị An'),scope==='congregation');
  assert.equal(markup.includes('Tổ 5 · Thị trấn Vĩnh An'),scope==='congregation');
  assert.doesNotMatch(markup,/<select[^>]*aria-label="Lọc tổ"/);
 }
});

test('Monthly chart renders team series on one shared axis without a pending-status line',async()=>{
 const {default:MonthlyAreaChart}=await import('../src/features/dashboard/MonthlyAreaChart.tsx');
 const markup=render(h(MonthlyAreaChart,{series:[{key:'1',label:'Tổ 1',months:[0,2,...Array(10).fill(0)],color:'#059f92'},{key:'2',label:'Tổ 2',months:[0,4,...Array(10).fill(0)],color:'#3978d4'}],title:'Số hồ sơ theo tháng'}));
 assert.match(markup,/Số hồ sơ theo tháng/);assert.match(markup,/Tổ 1/);assert.match(markup,/Tổ 2/);
 assert.equal((markup.match(/class="area-chart-line"/g)||[]).length,2);
 assert.doesNotMatch(markup,/Chờ duyệt|comparison|NaN|Infinity/);
});

test('Management contacts render in staff sidebar and never in public workspace',()=>{
 const contacts=[{name:'Người quản lý thử',dharmaName:'Pháp danh thử',role:'Thủ lĩnh',phone:'0901234567'}];
 for(const role of [null,'manager','admin','dev']){
  const markup=render(h(WorkspaceShell,{page:'dashboard',group:'children',staff:role?{id:'staff',username:'staff',role}:null,managementContacts:contacts,waiting,onNavigate:noop,onLogout:noop},h('p',null,'Content')));
  assert.equal(markup.includes('Người quản lý thử'),!!role);
  assert.equal(markup.includes('Pháp danh thử'),!!role);
  assert.equal(markup.includes('tel:0901234567'),!!role);
  if(role)assert.match(markup,/0901\.234\.567/);
 }
});

test('Overview has one monthly chart with registration/profile choices and keeps the team table',()=>{
 const markup=render(h(ManagementDashboard,{members:[member(1)],pending:[],schemas:defaultSchemas,canEdit:false,onOpen:noop,pendingPanel:()=>null,lastUpdated:'2026-12-10T00:00:00Z',onRefresh:async()=>{}}));
 assert.equal((markup.match(/aria-label="Thống kê theo tháng"/g)||[]).length,1);
 assert.match(markup,/aria-label="Dữ liệu theo tháng"/);
 assert.match(markup,/Số lượng hồ sơ theo tổ và chúng/);
 assert.doesNotMatch(markup,/Hồ sơ ghi nhận theo tháng|team-stats-month-detail/);
});
