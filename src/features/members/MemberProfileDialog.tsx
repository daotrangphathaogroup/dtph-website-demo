"use client";
import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Pencil, Check, Trash2 } from "lucide-react";
import type { Member } from "../../lib/types";
import { groupLabels } from "../../lib/types";
import type { ProfileValues, RegistrationSchema } from "../../lib/registration";
import { displayValue, profileFieldLabel, profileVisibleFields } from "../../lib/registration";
import { memberProfileValues } from "../../lib/member-profile";
import { initials } from "../../lib/utils";
import Dialog from "../../components/ui/Dialog";
import ActivityStatus from "../../components/ActivityStatus";
import { Badge, Button, FeatureSkeleton } from "../../components/ui/primitives";
const ProfileForm = dynamic(() => import("../../components/ProfileForm"), {
  loading: () => <FeatureSkeleton />,
});
export default function MemberProfileDialog({
  member,
  schema,
  editing,
  canEdit,
  approving,
  onClose,
  onEdit,
  onApprove,
  onSave,
  onDelete,
}: {
  member: Member;
  schema: RegistrationSchema;
  editing: boolean;
  canEdit: boolean;
  approving: boolean;
  onClose: () => void;
  onDelete: () => Promise<void>;
  onEdit: (edit: boolean) => void;
  onApprove: () => void;
  onSave: (values: ProfileValues) => Promise<void>;
}) {
  const [confirmDelete,setConfirmDelete]=useState(false),[deleting,setDeleting]=useState(false),[deleteError,setDeleteError]=useState('');
  async function remove(){
    if(deleting)return;
    setDeleting(true);setDeleteError('');
    try{await onDelete();}catch(e){setDeleteError((e as Error).message);}finally{setDeleting(false);}
  }
  const values = useMemo(() => memberProfileValues(member), [member]);
  return (
    <Dialog
      title={editing ? "Chỉnh sửa hồ sơ" : "Hồ sơ huynh đệ"}
      description={groupLabels[member.group]}
      onClose={onClose}
      className="profile-dialog"
      busy={deleting}
    >
      {editing && canEdit ? (
        <div inert={confirmDelete||deleting||undefined}>
        <ProfileForm
          key={member.id}
          compact
          schema={schema}
          initial={values}
          memberId={member.id}
          onCancel={() => onEdit(false)}
          onSave={onSave}
          onDelete={()=>setConfirmDelete(true)}
        />
        </div>
      ) : (
        <>
          <article className="identity-card" data-group={member.group}>
            <aside className="identity-portrait">
              {values.avatar ? <img src={String(values.avatar)} alt="Ảnh đại diện" width={108} height={144} /> : <span className="identity-initials">{initials(member.name)}</span>}
              <span>{groupLabels[member.group]}</span>
            </aside>
            <div className="identity-content">
              <header className="identity-heading">
                <div>
                  <h3>{member.name}</h3>
                  <span className="identity-id">ID · {member.id}</span>
                </div>
                {member.registrationStatus === "pending" && <Badge tone="gold">Chờ duyệt</Badge>}
              </header>
              <dl className="detail-grid">
                {profileVisibleFields(schema)
                  .filter(field => field.type !== "image" && !["id", "name"].includes(field.key))
                  .map(field => (
                    <div key={field.key} data-field={field.key}>
                      <dt>{profileFieldLabel(field)}</dt>
                      <dd>{field.key === "status"
                        ? <ActivityStatus value={values[field.key]} />
                        : field.type === "member" ? member.references?.[field.key]?.name ?? displayValue(values[field.key], field) : displayValue(values[field.key], field)}</dd>
                    </div>
                  ))}
              </dl>
            </div>
          </article>
          {!confirmDelete&&<footer className="form-actions">
            {canEdit&&<Button variant="danger" className="profile-delete-action" disabled={approving} onClick={()=>setConfirmDelete(true)}><Trash2 size={16}/>Xóa hồ sơ</Button>}
            {canEdit && member.registrationStatus === "pending" && (
              <Button busy={approving} onClick={onApprove}>
                <Check size={16} />
                Duyệt đăng ký
              </Button>
            )}
            {canEdit && (
              <Button
                variant={
                  member.registrationStatus === "pending"
                    ? "secondary"
                    : "primary"
                }
                onClick={() => onEdit(true)}
              >
                <Pencil size={16} />
                Chỉnh sửa thông tin
              </Button>
            )}
          </footer>}
        </>
      )}
          {deleteError&&<p className="error" role="alert">{deleteError}</p>}
          {canEdit&&confirmDelete&&<section className="profile-delete-confirm" role="group" aria-label="Xác nhận xóa hồ sơ">
            <strong>Xóa hồ sơ {member.name} ({member.id})?</strong>
            <p>Hồ sơ sẽ bị bỏ khỏi danh sách. Thông tin và lịch sử vẫn được lưu trong hệ thống.</p>
            <div className="form-actions"><Button variant="secondary" disabled={deleting} onClick={()=>{setConfirmDelete(false);setDeleteError('');}}>Hủy</Button><Button variant="danger" busy={deleting} onClick={()=>void remove()}><Trash2 size={16}/>Xác nhận xóa hồ sơ</Button></div>
          </section>}
    </Dialog>
  );
}
