import './tsx-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement as h} from 'react';
import {renderToStaticMarkup as render} from 'react-dom/server';
const {default:DuplicateReviewDialog}=await import('../src/features/members/DuplicateReviewDialog.tsx');
const {default:PendingRegistrations}=await import('../src/features/members/PendingRegistrations.tsx');
const {defaultSchemas}=await import('../src/lib/registration.ts');
const current={id:'new',name:'Nguyễn Minh An',group:'youth',birthday:'2000-01-01',phone:'0901234567',registrationStatus:'pending'};
const candidate={...current,id:'old',registrationStatus:'approved',phone:'0987654321'};
const match={member:candidate,reason:'Trùng họ tên, trùng ngày sinh'};
const noop=()=>{};
test('Comparison shows both identities, highlights different values and restricts discard to Admin/Dev',()=>{
 for(const canEdit of [true,false]){
  const markup=render(h(DuplicateReviewDialog,{current,matches:[match],schemas:defaultSchemas,canEdit,onClose:noop,onDiscard:noop,onApprove:noop}));
  assert.match(markup,/Phiếu đang xét duyệt/);assert.match(markup,/Hồ sơ trước đó/);
  assert.match(markup,/0901234567/);assert.match(markup,/0987654321/);assert.match(markup,/data-different="true"/);
  assert.equal(markup.includes('Bỏ phiếu đang xét duyệt'),canEdit);
  assert.equal(markup.includes('Giữ cả hai, duyệt phiếu mới'),canEdit);
 }
 const table=render(h(PendingRegistrations,{members:[current],registrationMatches:new Map([['new',[match]]]),canApprove:true,saving:new Set(),rejecting:null,onView:noop,onCompare:noop,onApprove:noop,onRejectRequest:noop,onReject:noop,onRefresh:noop}));
 assert.match(table,/Đối chiếu/);assert.match(table,/Có thể trùng hồ sơ/);
});
