import { Check, Contact, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { CurrentUserProfile } from '../types';
import {
  completeCurrentUserProfile,
  currentUserProfileError,
  emptyCurrentUserProfile,
} from '../utils/userProfile';

function ProfileFields({
  value,
  onChange,
}: {
  value: CurrentUserProfile;
  onChange: (profile: CurrentUserProfile) => void;
}) {
  const patch = (next: Partial<CurrentUserProfile>) => onChange({ ...value, ...next });
  return (
    <div className="user-profile-fields">
      <label>姓名 *<input autoComplete="name" value={value.name} onChange={(event) => patch({ name: event.target.value })} /></label>
      <label>邮箱<input autoComplete="email" type="email" value={value.email} onChange={(event) => patch({ email: event.target.value })} /></label>
      <label>电话 / WhatsApp<input autoComplete="tel" value={value.phoneOrWhatsApp} onChange={(event) => patch({ phoneOrWhatsApp: event.target.value })} /></label>
      <p>邮箱和电话 / WhatsApp 至少填写一项。信息会用于界面身份和之后新建的报价单。</p>
    </div>
  );
}

export function FirstRunProfileDialog({
  initialProfile,
  onSave,
}: {
  initialProfile?: CurrentUserProfile;
  onSave: (profile: CurrentUserProfile) => void;
}) {
  const [form, setForm] = useState(initialProfile ?? emptyCurrentUserProfile());
  const [error, setError] = useState('');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const next = completeCurrentUserProfile(form);
    const nextError = currentUserProfileError(next);
    if (nextError) {
      setError(nextError);
      return;
    }
    onSave(next);
  };

  return (
    <div className="dialog-layer onboarding-layer" role="presentation">
      <div className="dialog-backdrop onboarding-backdrop" />
      <section className="onboarding-dialog" role="dialog" aria-modal="true" aria-labelledby="onboarding-title">
        <div className="onboarding-icon"><Contact size={28} /></div>
        <div><span className="eyebrow">首次使用设置</span><h1 id="onboarding-title">先填写你的个人资料</h1><p>系统会用这些信息配置个人界面，并自动带入之后新建报价的卖方联系方式。</p></div>
        <form onSubmit={submit}>
          <ProfileFields value={form} onChange={(profile) => { setForm(profile); setError(''); }} />
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <button className="button primary onboarding-submit" type="submit"><Check size={17} />保存并进入系统</button>
        </form>
      </section>
    </div>
  );
}

export function UserProfileSettings({
  profile,
  onSave,
}: {
  profile: CurrentUserProfile;
  onSave: (profile: CurrentUserProfile) => void;
}) {
  const [form, setForm] = useState(profile);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  useEffect(() => setForm(profile), [profile]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const next = completeCurrentUserProfile(form);
    const nextError = currentUserProfileError(next);
    if (nextError) {
      setError(nextError);
      setNotice('');
      return;
    }
    onSave(next);
    setForm(next);
    setError('');
    setNotice('个人资料已保存，只影响之后新建的报价。');
  };

  return (
    <section className="settings-user-profile">
      <div className="settings-section-heading"><div><h2>个人资料</h2><p>用于当前界面和之后新建报价的卖方联系人。</p></div><Contact size={21} /></div>
      <form onSubmit={submit}>
        <ProfileFields value={form} onChange={(next) => { setForm(next); setError(''); setNotice(''); }} />
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        {notice ? <div className="settings-notice" role="status"><Check size={16} />{notice}</div> : null}
        <button className="button primary" type="submit"><Save size={16} />保存个人资料</button>
      </form>
    </section>
  );
}
