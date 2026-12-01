import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, KeyRound, LogOut, Moon, Sun, User as UserIcon } from 'lucide-react';
import { PageTransition } from '../components/PageTransition';
import { PasswordStrengthBar } from '../components/PasswordStrengthBar';
import { apiRequest, formatDateTime, isUnauthorizedError } from '../data/apiClient';
import type { User } from '../data/types';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';

export interface SettingsPageProps {
  readonly className?: string;
}

export const SettingsPage: React.FC<Readonly<SettingsPageProps>> = ({ className = '' }) => {
  const { user, setUser, logout } = useAuth();
  const { mode, toggleMode } = useTheme();
  const { pushToast } = useToast();

  const [nickname, setNickname] = useState(user?.nickname ?? '');
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingNick, setSavingNick] = useState(false);
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdError, setPwdError] = useState('');

  useEffect(() => {
    setNickname(user?.nickname ?? '');
  }, [user?.nickname]);

  const trimmedNick = nickname.trim();
  const nickInvalid = trimmedNick.length > 0 && (trimmedNick.length < 2 || trimmedNick.length > 20);
  const newPwdInvalid = newPassword.length > 0 && (newPassword.length < 6 || newPassword.length > 32);
  const confirmInvalid = confirmPassword.length > 0 && confirmPassword !== newPassword;

  const handleSaveNick = async (e: React.FormEvent) => {
    e.preventDefault();
    if (trimmedNick.length < 2 || trimmedNick.length > 20) {
      pushToast('昵称需为 2 到 20 个字', 'error');
      return;
    }
    setSavingNick(true);
    try {
      const updated = await apiRequest<User>('PUT', '/api/auth/profile', { nickname: trimmedNick });
      setUser(updated);
      pushToast('昵称已更新', 'success');
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        pushToast(err instanceof Error ? err.message : '修改失败', 'error');
      }
    } finally {
      setSavingNick(false);
    }
  };

  const handleSavePwd = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError('');
    if (!oldPassword) {
      setPwdError('请输入当前密码');
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 32) {
      setPwdError('新密码长度需为 6 到 32 位');
      return;
    }
    if (confirmPassword !== newPassword) {
      setPwdError('两次输入的新密码不一致');
      return;
    }

    setSavingPwd(true);
    try {
      await apiRequest<null>('PUT', '/api/auth/password', { oldPassword, newPassword });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      pushToast('密码修改成功，其他设备会话已失效', 'success');
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        const msg = err instanceof Error ? err.message : '修改失败';
        setPwdError(msg);
        pushToast(msg, 'error');
      }
    } finally {
      setSavingPwd(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    pushToast('已安全退出', 'default');
  };

  return (
    <PageTransition className={`mx-auto w-full max-w-[820px] px-4 pt-9 sm:px-6 lg:px-8 ${className}`}>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-medium text-ink">账号设置</h1>
        </div>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="glass-pill inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs text-status-danger hover:border-status-danger/50"
        >
          <LogOut className="h-3.5 w-3.5" />
          退出登录
        </button>
      </div>

      <div className="space-y-6">
        {/* Account Info Summary Card */}
        {user && (
          <section className="glass-surface rounded-[24px] p-6">
            <div className="mb-4 flex items-center gap-2 font-serif text-lg font-medium text-ink">
              <BadgeCheck className="h-4 w-4 text-accent" />
              账号信息
            </div>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-hairline bg-void/45 px-4 py-3">
                <div className="text-[11px] text-muted">注册邮箱</div>
                <div className="mt-1 truncate font-mono text-xs text-ink" title={user.email}>
                  {user.email}
                </div>
              </div>
              <div className="rounded-2xl border border-hairline bg-void/45 px-4 py-3">
                <div className="text-[11px] text-muted">账号角色</div>
                <div className="mt-1 text-xs font-medium text-ink">
                  {user.admin ? '管理员' : '普通用户'}
                </div>
              </div>
              <div className="rounded-2xl border border-hairline bg-void/45 px-4 py-3">
                <div className="text-[11px] text-muted">注册时间</div>
                <div className="mt-1 font-mono text-xs text-ink tabular-nums">
                  {formatDateTime(user.createdAt) || '—'}
                </div>
              </div>
              <div className="rounded-2xl border border-hairline bg-void/45 px-4 py-3">
                <div className="text-[11px] text-muted">账号状态</div>
                <div className="mt-1">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      user.enabled
                        ? 'bg-status-public/15 text-status-public'
                        : 'bg-status-danger/15 text-status-danger'
                    }`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    {user.enabled ? '正常' : '已停用'}
                  </span>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Theme Mode Switcher */}
        <section className="glass-surface flex flex-wrap items-center justify-between gap-4 rounded-[24px] p-6">
          <div>
            <h2 className="font-serif text-lg font-medium text-ink">界面主题</h2>
            <p className="mt-1 text-xs text-muted">
              当前：{mode === 'dark' ? '深色模式' : '浅色模式'}
            </p>
          </div>
          <button
            type="button"
            onClick={(e) => toggleMode(e)}
            className="glass-pill inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs text-ink hover:border-accent/50 hover:text-accent"
          >
            {mode === 'dark' ? <Sun className="h-4 w-4 text-accent" /> : <Moon className="h-4 w-4 text-accent" />}
            <span>切换至{mode === 'dark' ? '浅色模式' : '深色模式'}</span>
          </button>
        </section>

        {/* Profile */}
        <form onSubmit={handleSaveNick} className="glass-surface rounded-[24px] p-6">
          <div className="mb-4 flex items-center gap-2 font-serif text-lg font-medium text-ink">
            <UserIcon className="h-4 w-4 text-accent" />
            基本资料
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs text-muted">注册邮箱</label>
              <input
                type="text"
                disabled
                value={user?.email ?? ''}
                className="w-full rounded-2xl border border-hairline bg-void/40 px-4 py-2.5 font-mono text-xs text-muted"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs text-ink-secondary">昵称（2–20 字）</label>
              <input
                type="text"
                maxLength={20}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                className="w-full rounded-2xl border border-hairline bg-void/70 px-4 py-2.5 text-sm text-ink focus:border-accent focus:outline-none"
              />
              {nickInvalid && (
                <p className="mt-1 text-[11px] text-status-danger">昵称需为 2 到 20 个字</p>
              )}
            </div>
          </div>
          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={savingNick || trimmedNick.length < 2 || trimmedNick.length > 20}
              className="cursor-pointer rounded-full bg-accent px-5 py-2 text-xs font-medium text-on-accent hover:brightness-105 disabled:opacity-50"
            >
              {savingNick ? '保存中…' : '保存昵称'}
            </button>
          </div>
        </form>

        {/* Password */}
        <form onSubmit={handleSavePwd} className="glass-surface rounded-[24px] p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-serif text-lg font-medium text-ink">
              <KeyRound className="h-4 w-4 text-accent" />
              修改密码
            </div>
            {!user?.admin && (
              <Link to="/forgot" className="text-xs text-accent hover:underline">
                忘记原密码？
              </Link>
            )}
          </div>

          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs text-ink-secondary">当前密码</label>
              <input
                type="password"
                required
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                placeholder="请输入当前登录密码"
                className="w-full rounded-2xl border border-hairline bg-void/70 px-4 py-2.5 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs text-ink-secondary">新密码（6–32 位）</label>
                <input
                  type="password"
                  required
                  maxLength={32}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="至少 6 位字符"
                  className="w-full rounded-2xl border border-hairline bg-void/70 px-4 py-2.5 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                />
                {newPwdInvalid && (
                  <p className="mt-1 text-[11px] text-status-danger">新密码长度需为 6 到 32 位</p>
                )}
                <PasswordStrengthBar password={newPassword} />
              </div>

              <div>
                <label className="mb-1.5 block text-xs text-ink-secondary">确认新密码</label>
                <input
                  type="password"
                  required
                  maxLength={32}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="请再次输入新密码"
                  className="w-full rounded-2xl border border-hairline bg-void/70 px-4 py-2.5 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                />
                {confirmInvalid && (
                  <p className="mt-1 text-[11px] text-status-danger">两次输入的新密码不一致</p>
                )}
              </div>
            </div>

            {pwdError && <p className="text-xs text-status-danger">{pwdError}</p>}
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={savingPwd}
              className="cursor-pointer rounded-full bg-accent px-5 py-2 text-xs font-medium text-on-accent hover:brightness-105 disabled:opacity-50"
            >
              {savingPwd ? '更新中…' : '更新密码'}
            </button>
          </div>
        </form>
      </div>
    </PageTransition>
  );
};
