import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  KeyRound,
  Layers,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { ApertureLogo } from '../components/ApertureLogo';
import { PageTransition } from '../components/PageTransition';
import { PasswordStrengthBar } from '../components/PasswordStrengthBar';
import { forgotPassword, isDemoMode, requestForgotCode } from '../data/apiClient';
import { BRAND_META } from '../data/mockData';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';

export interface AuthPageProps {
  readonly initialTab?: 'login' | 'register' | 'forgot';
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const AuthPage: React.FC<Readonly<AuthPageProps>> = ({ initialTab = 'login' }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, login, register } = useAuth();
  const { pushToast } = useToast();

  const [tab, setTab] = useState<'login' | 'register' | 'forgot'>(initialTab);
  const [email, setEmail] = useState('');
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // 2-step forgot password state
  const [forgotStep, setForgotStep] = useState<1 | 2>(1);
  const [verifyCode, setVerifyCode] = useState('');
  const [sendingCode, setSendingCode] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setTab(initialTab);
    setEmail('');
    setNickname('');
    setPassword('');
    setConfirmPassword('');
    setForgotStep(1);
    setVerifyCode('');
    setError('');
  }, [initialTab]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const switchTab = (nextTab: 'login' | 'register' | 'forgot') => {
    setTab(nextTab);
    setEmail('');
    setNickname('');
    setPassword('');
    setConfirmPassword('');
    setForgotStep(1);
    setVerifyCode('');
    setError('');
    const targetPath = nextTab === 'login' ? '/login' : nextTab === 'register' ? '/register' : '/forgot';
    if (location.pathname !== targetPath) {
      navigate(targetPath, { replace: true });
    }
  };

  const trimmedEmail = email.trim();
  const trimmedNick = nickname.trim();
  const trimmedCode = verifyCode.trim();

  const emailInvalid = trimmedEmail.length > 0 && !EMAIL_RE.test(trimmedEmail);
  const nickInvalid = trimmedNick.length > 0 && (trimmedNick.length < 2 || trimmedNick.length > 20);
  const pwdInvalid = password.length > 0 && (password.length < 6 || password.length > 32);
  const confirmInvalid = confirmPassword.length > 0 && confirmPassword !== password;
  const codeInvalid = trimmedCode.length > 0 && !/^\d{6}$/.test(trimmedCode);

  const handleSendForgotCode = async () => {
    setError('');
    if (!EMAIL_RE.test(trimmedEmail)) {
      setError('请输入有效的注册邮箱地址');
      return;
    }
    if (cooldown > 0 || sendingCode) return;
    setSendingCode(true);
    try {
      await requestForgotCode(trimmedEmail);
      setCooldown(60);
      setForgotStep(2);
      pushToast(
        isDemoMode()
          ? '若邮箱已注册，验证码已发送（演示模式请查看浏览器控制台日志）'
          : '若邮箱已注册，验证码已发送（演示环境请查看服务端控制台日志）',
        'success',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '发送验证码失败');
    } finally {
      setSendingCode(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (tab === 'login') {
      if (!EMAIL_RE.test(trimmedEmail)) {
        setError('请输入有效的邮箱地址');
        return;
      }
      if (!password) {
        setError('请输入密码');
        return;
      }
      setSubmitting(true);
      try {
        const u = await login(trimmedEmail, password);
        pushToast(`欢迎回来，${u.nickname}`, 'success');
        navigate('/albums', { replace: true });
      } catch (err) {
        setError(err instanceof Error ? err.message : '登录失败');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (tab === 'register') {
      if (!EMAIL_RE.test(trimmedEmail)) {
        setError('请输入有效的邮箱地址');
        return;
      }
      if (trimmedNick.length < 2 || trimmedNick.length > 20) {
        setError('昵称需为 2 到 20 个字');
        return;
      }
      if (password.length < 6 || password.length > 32) {
        setError('密码长度需为 6 到 32 位');
        return;
      }
      if (confirmPassword !== password) {
        setError('两次输入的密码不一致');
        return;
      }
      setSubmitting(true);
      try {
        const u = await register(trimmedEmail, trimmedNick, password);
        pushToast(`欢迎加入拾光，${u.nickname}`, 'success');
        navigate('/albums', { replace: true });
      } catch (err) {
        setError(err instanceof Error ? err.message : '注册失败');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Forgot password
    if (forgotStep === 1) {
      await handleSendForgotCode();
      return;
    }

    if (!EMAIL_RE.test(trimmedEmail)) {
      setError('请输入有效的邮箱地址');
      return;
    }
    if (!/^\d{6}$/.test(trimmedCode)) {
      setError('请输入 6 位数字验证码');
      return;
    }
    if (password.length < 6 || password.length > 32) {
      setError('新密码长度需为 6 到 32 位');
      return;
    }
    if (confirmPassword !== password) {
      setError('两次输入的新密码不一致');
      return;
    }

    setSubmitting(true);
    try {
      await forgotPassword(trimmedEmail, trimmedCode, password);
      pushToast('密码已重置，请使用新密码登录', 'success');
      switchTab('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : '重置密码失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageTransition className="mx-auto flex min-h-[100dvh] w-full max-w-[1380px] flex-col justify-center px-5 py-10 lg:flex-row lg:items-center lg:gap-16 lg:px-10">
      {/* Left 55% Editorial Showcase */}
      <div className="flex flex-1 flex-col justify-between lg:py-8">
        <div className="flex items-center gap-3.5">
          <ApertureLogo size={42} />
          <div>
            <div className="font-serif text-xl font-medium text-ink">{BRAND_META.name}</div>
            <div className="text-xs text-muted">{BRAND_META.subtitle}</div>
          </div>
        </div>

        {/* Staggered Floating Photo Triptych */}
        <div className="relative my-10 hidden h-[340px] sm:block">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="glass-surface absolute left-0 top-4 w-[76%] overflow-hidden rounded-[22px]"
          >
            <img
              src={BRAND_META.loginPreviewPhotos[0].src}
              alt={BRAND_META.loginPreviewPhotos[0].title}
              className="h-[260px] w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/15" />
            <div className="absolute bottom-4 left-5">
              <div className="font-serif text-xl text-white">{BRAND_META.loginPreviewPhotos[0].title}</div>
              <div className="mt-0.5 text-xs text-white/75">{BRAND_META.loginPreviewPhotos[0].subtitle}</div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 28, x: 16 }}
            animate={{ opacity: 1, y: 0, x: 0 }}
            transition={{ duration: 0.75, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="glass-surface absolute bottom-0 right-2 w-[38%] overflow-hidden rounded-[20px] shadow-2xl"
          >
            <img
              src={BRAND_META.loginPreviewPhotos[2].src}
              alt={BRAND_META.loginPreviewPhotos[2].title}
              className="h-[195px] w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
            <div className="absolute bottom-3 left-3.5 font-serif text-sm text-white">
              {BRAND_META.loginPreviewPhotos[2].title}
            </div>
          </motion.div>
        </div>

        {/* Poetic Headline */}
        <div className="mt-6 sm:mt-0">
          <h1 className="max-w-xl font-serif text-3xl leading-snug font-medium text-ink sm:text-[38px]">
            “{BRAND_META.heroQuote}”
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-ink-secondary">{BRAND_META.heroSub}</p>
          <div className="mt-5 flex flex-wrap gap-2.5 text-xs text-muted">
            <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5">
              <Layers className="h-3.5 w-3.5 text-accent" />3 层导航
            </span>
            <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-accent" />30 天回收站
            </span>
            <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5">
              <Sparkles className="h-3.5 w-3.5 text-accent" />原图与评论
            </span>
          </div>
        </div>
      </div>

      {/* Right 45% Floating Frosted Glass Auth Card */}
      <div className="mt-10 w-full max-w-[440px] self-center lg:mt-0">
        <div className="glass-surface rounded-[28px] p-7 sm:p-8">
          {user && (
            <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-hairline bg-void/60 px-3.5 py-2 text-xs text-ink-secondary">
              <span className="truncate">当前已登入：{user.nickname}</span>
              <div className="flex shrink-0 items-center gap-2.5">
                <Link to="/settings" className="text-accent hover:underline">
                  账号设置
                </Link>
                <Link to="/albums" className="text-ink hover:text-accent">
                  返回相册
                </Link>
              </div>
            </div>
          )}

          <h2 className="font-serif text-2xl font-medium text-ink">
            {tab === 'login' ? '欢迎回来' : tab === 'register' ? '注册账号' : '找回密码'}
          </h2>
          <p className="mt-1 text-xs text-muted">
            {tab === 'login'
              ? '用注册时的邮箱登录'
              : tab === 'register'
                ? '填写邮箱、昵称和密码即可开始使用'
                : '通过邮箱验证码重置密码（管理员账号不支持自助重置）'}
          </p>

          {tab === 'forgot' && (
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl border border-hairline bg-void/50 p-1 text-center text-[11px]">
              <div
                className={`rounded-xl py-1.5 font-medium transition-colors ${
                  forgotStep === 1 ? 'bg-accent text-on-accent' : 'text-muted'
                }`}
              >
                1. 获取验证码
              </div>
              <div
                className={`rounded-xl py-1.5 font-medium transition-colors ${
                  forgotStep === 2 ? 'bg-accent text-on-accent' : 'text-muted'
                }`}
              >
                2. 验证并重置
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {/* Email field */}
            {!(tab === 'forgot' && forgotStep === 2) && (
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs text-ink-secondary">
                  <Mail className="h-3.5 w-3.5 text-muted" />
                  邮箱地址
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="请输入邮箱地址"
                  className="w-full rounded-2xl border border-hairline bg-void/70 px-4 py-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                />
                {tab !== 'login' && emailInvalid && (
                  <p className="mt-1 text-[11px] text-status-danger">请输入有效的邮箱格式</p>
                )}
              </div>
            )}

            {/* Forgot Step 2 target email summary + resend */}
            {tab === 'forgot' && forgotStep === 2 && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-hairline bg-void/60 px-4 py-3 text-xs">
                <div className="min-w-0">
                  <div className="text-[11px] text-muted">目标邮箱</div>
                  <div className="truncate font-mono text-ink">{trimmedEmail}</div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={cooldown > 0 || sendingCode}
                    onClick={() => void handleSendForgotCode()}
                    className="glass-pill inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-[11px] text-accent hover:border-accent/50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${sendingCode ? 'animate-spin' : ''}`} />
                    <span>{cooldown > 0 ? `${cooldown}s` : '重发'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotStep(1);
                      setError('');
                    }}
                    className="cursor-pointer text-[11px] text-muted hover:text-ink"
                  >
                    更换
                  </button>
                </div>
              </div>
            )}

            {/* Register Nickname */}
            {tab === 'register' && (
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs text-ink-secondary">
                  <UserIcon className="h-3.5 w-3.5 text-muted" />
                  <span>昵称（2–20 字）</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={20}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="例如：小毛"
                  className="w-full rounded-2xl border border-hairline bg-void/70 px-4 py-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                />
                {nickInvalid && (
                  <p className="mt-1 text-[11px] text-status-danger">昵称需为 2 到 20 个字</p>
                )}
              </div>
            )}

            {/* Forgot Step 2 Verification Code */}
            {tab === 'forgot' && forgotStep === 2 && (
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs text-ink-secondary">
                  <ShieldCheck className="h-3.5 w-3.5 text-muted" />
                  <span>6 位验证码</span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="请输入 6 位数字验证码"
                  className="w-full rounded-2xl border border-hairline bg-void/70 px-4 py-3 font-mono text-sm tracking-[0.25em] text-ink placeholder:tracking-normal placeholder:text-muted focus:border-accent focus:outline-none"
                />
                {codeInvalid && (
                  <p className="mt-1 text-[11px] text-status-danger">请输入完整的 6 位数字验证码</p>
                )}
              </div>
            )}

            {/* Password field (Login, Register, Forgot Step 2) */}
            {(tab !== 'forgot' || forgotStep === 2) && (
              <div>
                <label className="mb-1.5 flex items-center justify-between text-xs text-ink-secondary">
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 text-muted" />
                    <span>{tab === 'forgot' ? '新密码（6–32 位）' : tab === 'register' ? '设置密码（6–32 位）' : '登录密码'}</span>
                  </span>
                  {tab === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchTab('forgot')}
                      className="cursor-pointer text-[11px] text-accent hover:underline"
                    >
                      忘记密码？
                    </button>
                  )}
                </label>
                <input
                  type="password"
                  required
                  maxLength={32}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="6 到 32 位字符"
                  className="w-full rounded-2xl border border-hairline bg-void/70 px-4 py-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                />
                {tab !== 'login' && pwdInvalid && (
                  <p className="mt-1 text-[11px] text-status-danger">密码长度需为 6 到 32 位</p>
                )}
                {tab !== 'login' && <PasswordStrengthBar password={password} />}
              </div>
            )}

            {/* Confirm Password (Register, Forgot Step 2) */}
            {(tab === 'register' || (tab === 'forgot' && forgotStep === 2)) && (
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs text-ink-secondary">
                  <Lock className="h-3.5 w-3.5 text-muted" />
                  <span>{tab === 'forgot' ? '确认新密码' : '确认密码'}</span>
                </label>
                <input
                  type="password"
                  required
                  maxLength={32}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="请再次输入密码"
                  className="w-full rounded-2xl border border-hairline bg-void/70 px-4 py-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                />
                {confirmInvalid && (
                  <p className="mt-1 text-[11px] text-status-danger">两次输入的密码不一致</p>
                )}
              </div>
            )}

            {error && <p className="text-xs text-status-danger">{error}</p>}

            {tab === 'forgot' && forgotStep === 1 ? (
              <div className="space-y-2.5 pt-1">
                <button
                  type="submit"
                  disabled={sendingCode || cooldown > 0}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-accent py-3 text-sm font-medium text-on-accent shadow-[0_12px_28px_-8px_var(--sg-halo-warm)] transition-all hover:brightness-105 active:scale-[0.98] disabled:opacity-50"
                >
                  <span>
                    {sendingCode
                      ? '发送中…'
                      : cooldown > 0
                        ? `重新获取验证码 (${cooldown}s)`
                        : '获取验证码'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                {EMAIL_RE.test(trimmedEmail) && (
                  <button
                    type="button"
                    onClick={() => {
                      setForgotStep(2);
                      setError('');
                    }}
                    className="w-full cursor-pointer py-1 text-center text-xs text-muted hover:text-accent"
                  >
                    已有验证码？直接填写重置
                  </button>
                )}
              </div>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="mt-2 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-accent py-3 text-sm font-medium text-on-accent shadow-[0_12px_28px_-8px_var(--sg-halo-warm)] transition-all hover:brightness-105 active:scale-[0.98] disabled:opacity-50"
              >
                <span>
                  {submitting
                    ? '处理中…'
                    : tab === 'login'
                      ? '进入相册'
                      : tab === 'register'
                        ? '完成注册并进入'
                        : '确认重置密码'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </form>

          <div className="mt-5 text-center text-xs text-muted">
            {tab === 'login' ? (
              <>
                还没有账号？
                <button
                  type="button"
                  onClick={() => switchTab('register')}
                  className="ml-1 cursor-pointer text-accent hover:underline"
                >
                  注册一个
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => switchTab('login')}
                className="cursor-pointer text-accent hover:underline"
              >
                返回账号登录
              </button>
            )}
          </div>

          {tab === 'login' && (
            <div className="mt-6 border-t border-hairline pt-5">
              <div className="mb-2.5 flex items-center gap-1.5 text-[11px] text-muted">
                <KeyRound className="h-3 w-3 text-accent" />
                演示账号（点击快速填入）
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {BRAND_META.demoAccounts.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.pwd);
                      setError('');
                    }}
                    className="cursor-pointer rounded-2xl border border-hairline bg-void/60 p-3 text-left transition-colors hover:border-accent/45"
                  >
                    <div className="text-[11px] font-medium text-ink">{acc.label}</div>
                    <div className="mt-0.5 truncate font-mono text-[10px] text-muted">{acc.email}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </PageTransition>
  );
};
