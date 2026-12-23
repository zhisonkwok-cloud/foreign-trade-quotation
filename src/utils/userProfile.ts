import type { CurrentUserProfile } from '../types';

export const emptyCurrentUserProfile = (): CurrentUserProfile => ({
  name: '',
  email: '',
  phoneOrWhatsApp: '',
  completedAt: '',
  updatedAt: '',
});

export const normalizeCurrentUserProfile = (
  profile?: Partial<CurrentUserProfile>,
): CurrentUserProfile => ({
  name: profile?.name?.trim() ?? '',
  email: profile?.email?.trim() ?? '',
  phoneOrWhatsApp: profile?.phoneOrWhatsApp?.trim() ?? '',
  completedAt: profile?.completedAt ?? '',
  updatedAt: profile?.updatedAt ?? '',
});

export const currentUserProfileError = (profile: CurrentUserProfile) => {
  if (!profile.name.trim()) return '请填写姓名。';
  if (!profile.email.trim() && !profile.phoneOrWhatsApp.trim()) {
    return '邮箱和电话 / WhatsApp 至少填写一项。';
  }
  if (profile.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim())) {
    return '请输入有效的邮箱地址。';
  }
  return '';
};

export const isCurrentUserProfileValid = (profile?: CurrentUserProfile) =>
  Boolean(profile && !currentUserProfileError(profile));

export const completeCurrentUserProfile = (profile: CurrentUserProfile) => {
  const normalized = normalizeCurrentUserProfile(profile);
  const now = new Date().toISOString();
  return {
    ...normalized,
    completedAt: normalized.completedAt || now,
    updatedAt: now,
  };
};
