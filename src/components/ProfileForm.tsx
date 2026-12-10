'use client';
import {useId, useState} from 'react';
import {Trash2} from 'lucide-react';
import type {ProfileField, RegistrationSchema, ProfileValues} from '../lib/registration';
import RecognitionTagEditor from './RecognitionTagEditor';
import {profileFieldLabel, profileVisibleFields, normalizeRegistrationSchema} from '../lib/registration';
import {currentWard, getTeam, groupForTeam, teamAreas, teamsForGroup, teamOptionLabel} from '../lib/areas';
import {legacyProvinces} from '../lib/provinces';
import MemberPicker from './MemberPicker';
import PortraitInput from './PortraitInput';
import {Button, Feedback} from './ui/primitives';
import DateInput from './ui/DateInput';
import {todayInVietnam} from '../lib/dashboard';
type Props = {
  schema: RegistrationSchema;
  initial?: ProfileValues;
  publicForm?: boolean;
  compact?: boolean;
  memberId?: string;
  onSave: (values: ProfileValues) => Promise<void>;
  onCancel?: () => void;
  onDelete?: () => void;
};
export default function ProfileForm({
  schema,
  initial = {},
  publicForm = false,
  compact = false,
  memberId,
  onSave,
  onCancel,
  onDelete,
}: Props) {
  const initialFields = profileVisibleFields(schema).filter((f) => !publicForm || !f.staffOnly);
  const [values, setValues] = useState<ProfileValues>(() =>
      Object.fromEntries(initialFields.map((f) => [f.key, initial[f.key] ?? ''])),
    ),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [processing, setProcessing] = useState(false);
  const group = groupForTeam(schema.group, values.address, values.team);
  const fields = profileVisibleFields(group === schema.group ? schema : normalizeRegistrationSchema({...schema, group})).filter(f => !publicForm || !f.staffOnly);
  const inputPrefix = useId(),
    occupationList = useId();
  const update = (key: string, value: string) =>
    setValues((v) => ({
      ...v,
      [key]: value,
      ...(key === 'address' ? {team: getTeam(value) ?? ''} : {}),
    }));
  function control(f: ProfileField) {
    const label = profileFieldLabel(f),
      id = `${inputPrefix}-${f.key}`,
      value = Array.isArray(values[f.key]) ? '' : String(values[f.key] ?? '');
    if (f.readOnly)
      return <input id={id} value={f.key === 'addressNew' ? currentWard(values.address) : value} readOnly aria-readonly="true" className="system-field" />;
    if (f.type === 'date')
      return <DateInput id={id} required={f.required} value={value} max={f.key === 'birthday' ? todayInVietnam() : undefined} autoComplete={f.key === 'birthday' ? 'bday' : 'off'} onChange={next => update(f.key, next)} />;
    if (f.type === 'tags') return <RecognitionTagEditor value={values[f.key]} onChange={tags=>setValues(v=>({...v,[f.key]:tags}))} />;
    if (f.type === 'image')
      return (
        <PortraitInput
          value={String(value)}
          onChange={(v) => update(f.key, v)}
          onError={setError}
          onProcessing={setProcessing}
        />
      );
    if (f.type === 'member')
      return (
        <MemberPicker
          value={String(value)}
          label={label}
          required={f.required}
          onChange={(v) => update(f.key, v)}
          excludeId={memberId}
        />
      );
    if (['select', 'team', 'ward', 'province'].includes(f.type))
      return (
        <>
          <select
            id={id}
            required={f.required}
            value={f.allowOther && String(value).startsWith('Khác: ') ? 'Khác' : value}
            onChange={(e) => update(f.key, e.target.value)}
          >
            <option value="">
              {f.type === 'ward'
                ? 'Chọn phường/xã theo địa chỉ cũ'
                : f.type === 'province'
                  ? 'Chọn tỉnh/thành theo địa chỉ cũ'
                  : `Chọn ${label.toLocaleLowerCase('vi')}`}
            </option>
            {f.key === 'position' && value && !f.options?.includes(String(value)) && (
              <option value={value} disabled>{value} (giá trị cũ)</option>
            )}
            {f.type === 'ward' && value && getTeam(value) === null && (
              <option value={value}>{value}</option>
            )}
            {f.type === 'ward'
              ? teamsForGroup().map((team) => (
                  <optgroup key={team} label={`Tổ ${team}`}>
                    {teamAreas[team].map((ward) => (
                      <option key={ward} value={ward}>
                        {ward}
                      </option>
                    ))}
                  </optgroup>
                ))
              : (f.type === 'province'
                  ? legacyProvinces
                  : f.type === 'team'
                    ? teamsForGroup().map(String)
                    : (f.options ?? [])
                ).map((option) => (
                  <option key={option} value={option}>
                    {f.type === 'team' ? teamOptionLabel(option) : option}
                  </option>
                ))}
          </select>
          {f.allowOther && (value === 'Khác' || String(value).startsWith('Khác: ')) && (
            <input
              aria-label="Nghề nghiệp khác"
              value={String(value).startsWith('Khác: ') ? String(value).slice(6) : ''}
              placeholder="Ghi rõ nghề nghiệp (nếu có)"
              maxLength={190}
              onChange={(e) => update(f.key, e.target.value ? 'Khác: ' + e.target.value : 'Khác')}
            />
          )}
        </>
      );
    if (f.type === 'textarea')
      return (
        <textarea
          id={id}
          required={f.required}
          value={value}
          maxLength={5000}
          rows={3}
          onChange={(e) => update(f.key, e.target.value)}
        />
      );
    return (
      <>
        <input
          id={id}
          lang="vi"
          type={
            f.type === 'year' || f.type === 'number'
              ? 'number'
              : f.type === 'phone'
                ? 'tel'
                : 'text'
          }
          required={f.required}
          value={value}
          min={f.type === 'year' ? 1900 : f.type === 'number' ? 0 : undefined}
          max={
            f.key === 'birthday'
              ? new Date().toLocaleDateString('en-CA')
              : f.type === 'year'
                ? new Date().getFullYear()
                : f.type === 'number'
                  ? 100000
                  : undefined
          }
          step={f.type === 'year' || f.type === 'number' ? 1 : undefined}
          maxLength={200}
          inputMode={f.type === 'phone' ? 'tel' : undefined}
          pattern={f.type === 'phone' ? '0[35789][0-9]{8}' : undefined}
          list={f.key === 'occupation' ? occupationList : undefined}
          autoComplete={f.key === 'name' ? 'name' : f.key === 'phone' ? 'tel' : 'off'}
          onChange={(e) => update(f.key, e.target.value)}
        />
        {f.key === 'occupation' && (
          <datalist id={occupationList}>
            <option value="Học sinh" />
            <option value="Sinh viên" />
          </datalist>
        )}
      </>
    );
  }
  return (
    <form
      className={`profile-form ${publicForm ? 'profile-form-simple' : ''} ${compact ? 'profile-form-compact' : ''}`}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || processing) return;
        setError('');
        for (const f of fields)
          if (
            f.required &&
            !f.readOnly &&
            String(values[f.key] ?? '').trim() === ''
          ) {
            setError('Vui lòng cung cấp ' + profileFieldLabel(f) + '.');
            return;
          }
        setBusy(true);
        try {
          await onSave(
            Object.fromEntries(
              Object.entries(values).filter(
                ([key]) => fields.some(f => f.key === key && !f.readOnly),
              ),
            ),
          );
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset disabled={busy} className="profile-fieldset">
        <legend className="sr-only">Thông tin hồ sơ huynh đệ</legend>
        <div className="form-grid">
          {fields.map((f) => (
            <div
              className={`field ${['image', 'textarea'].includes(f.type) || f.key === 'status' ? 'span-two' : ''}`}
              key={f.key}
              data-field={f.key}
            >
              <label
                className="field-title"
                htmlFor={
                  f.type === 'image' || f.type === 'member' || f.key === 'status' ? undefined : `${inputPrefix}-${f.key}`
                }
              >
                {profileFieldLabel(f)}
                {f.required ? <span className="required" aria-hidden="true"> *</span> : !f.readOnly && !profileFieldLabel(f).includes("(nếu có)") && " (nếu có)"}
              </label>
              {control(f)}
              {f.key === 'team' && (
                <small className="muted">Tự điền theo phường; có thể chọn lại Tổ. Tổ 4/5 luôn thuộc Đạo tràng.</small>
              )}
              {f.readOnly && <small className="muted">{f.key === "addressNew" ? "Tự đối chiếu từ địa chỉ cũ" : "Hệ thống tự tạo"}</small>}
            </div>
          ))}
        </div>
      </fieldset>
      {group !== schema.group && <p className="muted" role="status">Tổ 4/5 thuộc Đạo tràng. Hồ sơ sẽ chuyển sang Đạo tràng khi lưu.</p>}
      {error && <Feedback>{error}</Feedback>}
      <div className={`form-actions${onDelete ? " profile-edit-actions" : ""}`}>
        {onDelete&&<Button variant="danger" className="profile-delete-action" disabled={busy||processing} onClick={onDelete}><Trash2 size={16}/>Xóa hồ sơ</Button>}
        {onCancel && (
          <Button variant="secondary" disabled={busy} onClick={onCancel}>
            Hủy
          </Button>
        )}
        <Button type="submit" busy={busy} disabled={processing}>
          {processing
            ? 'Hoàn tất cắt ảnh để tiếp tục'
            : busy
              ? 'Đang lưu…'
              : publicForm
                ? 'Gửi thông tin đăng ký'
                : 'Lưu thông tin'}
        </Button>
      </div>
    </form>
  );
}
