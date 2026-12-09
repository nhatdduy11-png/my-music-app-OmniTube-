import React, { useState } from 'react';
import { X, Mail, Lock, User as UserIcon, Loader2, CheckCircle2, Cloud, AlertCircle } from 'lucide-react';
import { Lang } from '../i18n';
import { FIREBASE_PROJECT_ID } from '../firebase';

interface YouTubeAuthModalProps {
  lang: Lang;
  onClose: () => void;
  onSignInGoogle: () => Promise<unknown>;
  onSignInEmail: (email: string, password: string) => Promise<unknown>;
  onRegisterEmail: (name: string, email: string, password: string) => Promise<unknown>;
}

function mapFirebaseAuthError(err: unknown, isVi: boolean): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: string }).code) : '';
  const msg = err instanceof Error ? err.message : String(err);

  if (code === 'auth/popup-closed-by-user') {
    return isVi ? 'Bạn đã đóng cửa sổ đăng nhập Google.' : 'Google sign-in popup was closed.';
  }
  if (code === 'auth/operation-not-allowed') {
    return isVi
      ? `Đăng nhập Email/Mật khẩu chưa được bật trong Firebase Console (Project: ${FIREBASE_PROJECT_ID} → Authentication → Sign-in method → Email/Password). Bạn có thể dùng "Đăng nhập bằng Google (Gmail)" ngay bây giờ!`
      : `Email/Password sign-in is not enabled yet in Firebase Console (${FIREBASE_PROJECT_ID} → Authentication → Sign-in method). Use Google Sign-In immediately!`;
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return isVi ? 'Email hoặc mật khẩu chưa chính xác.' : 'Incorrect email or password.';
  }
  if (code === 'auth/email-already-in-use') {
    return isVi ? 'Email này đã được đăng ký. Hãy chuyển sang tab Đăng nhập.' : 'Email is already registered.';
  }
  if (code === 'auth/weak-password') {
    return isVi ? 'Mật khẩu cần tối thiểu 6 ký tự.' : 'Password must be at least 6 characters.';
  }
  if (code === 'auth/invalid-email') {
    return isVi ? 'Định dạng email không hợp lệ.' : 'Invalid email address.';
  }
  return msg || (isVi ? 'Không thể đăng nhập. Vui lòng thử lại.' : 'Authentication failed.');
}

export const YouTubeAuthModal: React.FC<YouTubeAuthModalProps> = ({
  lang,
  onClose,
  onSignInGoogle,
  onSignInEmail,
  onRegisterEmail,
}) => {
  const isVi = lang === 'vi';
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'google' | 'email' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const handleGoogle = async () => {
    setErrorMsg('');
    setBusy('google');
    try {
      await onSignInGoogle();
      onClose();
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err, isVi));
    } finally {
      setBusy(null);
    }
  };

  const handleSubmitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!email.trim() || !password) {
      setErrorMsg(isVi ? 'Vui lòng nhập đầy đủ email và mật khẩu.' : 'Please enter email and password.');
      return;
    }
    setBusy('email');
    try {
      if (mode === 'login') {
        await onSignInEmail(email, password);
      } else {
        await onRegisterEmail(name, email, password);
      }
      onClose();
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err, isVi));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      data-testid="yt-auth-modal"
      className="fixed inset-0 z-[160] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#18181b] border border-white/[0.1] shadow-2xl overflow-hidden text-zinc-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-red-600/15 border border-red-500/35 flex items-center justify-center">
              <Cloud className="w-4 h-4 text-red-500" />
            </span>
            <div>
              <h3 className="text-[15px] font-medium text-white">
                {isVi ? 'Đăng nhập OmniTube' : 'Sign in to OmniTube'}
              </h3>
              <p className="text-[12px] text-zinc-400">
                {isVi
                  ? 'Đồng bộ lịch sử xem, video đã thích & kênh đăng ký'
                  : 'Sync watch history, liked videos & subscriptions'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isVi ? 'Đóng' : 'Close'}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] cursor-pointer transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Primary 1-Click Google / Gmail Cloud Sign-In */}
          <button
            type="button"
            disabled={busy !== null}
            onClick={handleGoogle}
            data-testid="yt-auth-google-btn"
            className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-zinc-100 text-zinc-950 font-medium text-sm flex items-center justify-center gap-2.5 transition cursor-pointer disabled:opacity-60"
          >
            {busy === 'google' ? (
              <Loader2 className="w-4 h-4 animate-spin text-zinc-900" />
            ) : (
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
            )}
            <span>
              {isVi ? 'Tiếp tục với Google (Gmail)' : 'Continue with Google (Gmail)'}
            </span>
          </button>

          {/* Divider */}
          <div className="flex items-center gap-3 text-[12px] text-zinc-400">
            <div className="flex-1 h-px bg-zinc-800" />
            <span>{isVi ? 'hoặc dùng Email & Mật khẩu' : 'or use Email & Password'}</span>
            <div className="flex-1 h-px bg-zinc-800" />
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[#0a0a0d] border border-zinc-800 text-xs">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
              }}
              className={`py-1.5 rounded-md font-semibold transition cursor-pointer ${
                mode === 'login' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {isVi ? 'Đăng nhập Email' : 'Email Sign In'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg('');
              }}
              className={`py-1.5 rounded-md font-semibold transition cursor-pointer ${
                mode === 'register' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {isVi ? 'Đăng ký mới' : 'Create Account'}
            </button>
          </div>

          {/* Email Form */}
          <form onSubmit={handleSubmitEmail} className="space-y-3">
            {mode === 'register' && (
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-zinc-400 block">
                  {isVi ? 'Tên hiển thị' : 'Display name'}
                </label>
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#0b0b0e] border border-zinc-800 focus-within:border-zinc-500">
                  <UserIcon className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={100}
                    placeholder={isVi ? 'Nguyễn Văn A' : 'Your name'}
                    className="w-full bg-transparent text-xs text-white placeholder:text-zinc-600 outline-none"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-400 block">Email</label>
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#0b0b0e] border border-zinc-800 focus-within:border-zinc-500">
                <Mail className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  maxLength={254}
                  placeholder="tenban@gmail.com"
                  className="w-full bg-transparent text-xs text-white placeholder:text-zinc-600 outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-400 block">
                {isVi ? 'Mật khẩu' : 'Password'}
              </label>
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#0b0b0e] border border-zinc-800 focus-within:border-zinc-500">
                <Lock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-transparent text-xs text-white placeholder:text-zinc-600 outline-none"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-lg bg-red-950/50 border border-red-800/60 text-red-300 text-[11px] leading-relaxed flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy !== null}
              className="w-full py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
            >
              {busy === 'email' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {mode === 'login'
                  ? isVi
                    ? 'Đăng nhập bằng Email'
                    : 'Sign in with Email'
                  : isVi
                  ? 'Tạo tài khoản & Gửi xác minh'
                  : 'Create Account'}
              </span>
            </button>
          </form>

          {/* Sync Guarantee Note */}
          <div className="pt-2 border-t border-zinc-800/80 flex items-start gap-2 text-[11px] text-zinc-400 leading-relaxed">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              {isVi
                ? 'Lịch sử video đã xem (kèm vị trí đang xem dở), Video đã thích, Xem sau và Kênh đăng ký sẽ tự động hợp nhất & đồng bộ theo tài khoản của bạn.'
                : 'Watch history (with resume positions), Liked videos, Watch later, and Subscriptions automatically merge and sync across devices.'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
