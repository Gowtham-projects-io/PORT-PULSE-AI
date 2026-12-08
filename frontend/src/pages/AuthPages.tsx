import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Anchor, ArrowRight, KeyRound, Lock, Mail, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { PortPulseLogo } from '../components/common/UIPrimitives';
import { UserRole } from '../types';

type AuthMode = 'login' | 'register' | 'forgot';

const DEMO_ROLES: Array<{ role: UserRole; label: string; desc: string; badge: string }> = [
  {
    role: 'administrator',
    label: 'Administrator',
    desc: 'Full port intelligence, user management & system configuration',
    badge: 'ADMIN',
  },
  {
    role: 'port_operator',
    label: 'Port Operator',
    desc: 'Berth allocation, vessel assignments & operational restrictions',
    badge: 'PORT OPS',
  },
  {
    role: 'shipping_operator',
    label: 'Shipping Operator',
    desc: 'Fleet monitoring, AI ETA predictions & JIT speed optimization',
    badge: 'FLEET',
  },
  {
    role: 'viewer',
    label: 'Viewer',
    desc: 'Read-only access to dashboards, environmental ESG & reports',
    badge: 'READONLY',
  },
];

export const AuthPages: React.FC = () => {
  const { login, register, demoLogin } = useAuth();
  const [mode, setMode] = useState<AuthMode>('login');
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [organization, setOrganization] = useState('');
  const [role, setRole] = useState<'viewer' | 'shipping_operator'>('shipping_operator');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(usernameOrEmail, password);
      } else if (mode === 'register') {
        await register({
          email,
          username,
          full_name: fullName,
          organization: organization || 'Maritime Partner',
          password,
          role,
        });
      } else {
        if (resetToken.trim() && newPassword.trim()) {
          const res = await api.resetPassword(resetToken.trim(), newPassword);
          setInfo(res.message);
        } else {
          const res = await api.forgotPassword(email);
          setInfo(res.message);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async (r: UserRole) => {
    setError('');
    setSubmitting(true);
    try {
      await demoLogin(r);
    } catch (err: any) {
      setError(err.message || 'Demo login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Enterprise Brief */}
        <motion.div
          initial={{ opacity: 0, x: -14 }}
          animate={{ opacity: 1, x: 0 }}
          className="lg:col-span-6 bg-[#FFFFFF] border border-[#DCE5EC] shadow-softCard rounded-2xl p-7 flex flex-col justify-between"
        >
          <div>
            <PortPulseLogo />
            <div className="mt-7">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#078F91]/10 text-[#078F91] border border-[#078F91]/30">
                <Anchor className="w-3.5 h-3.5" /> Enterprise Maritime Intelligence & JIT Platform
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold font-display text-[#183247] mt-4 leading-tight">
                AI-Powered Port Operations & Just-In-Time Vessel Arrival Control
              </h1>
              <p className="text-sm text-[#718397] mt-3 leading-relaxed">
                Predict berth availability 48–72 hours ahead, optimize slow-steaming vessel speeds to reduce anchorage
                delays and CO₂ emissions, and monitor port infrastructure through an interactive 3D digital twin.
              </p>
            </div>
          </div>

          <div className="mt-7">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#078F91] mb-3 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" /> Instant Role-Based Demo Access
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DEMO_ROLES.map((item) => (
                <button
                  key={item.role}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemo(item.role)}
                  className="text-left p-3 rounded-xl bg-[#F8FAFC] hover:bg-[#FFFFFF] border border-[#DCE5EC] hover:border-[#078F91] transition group shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#183247] group-hover:text-[#078F91]">
                      {item.label}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#E8EEF3] text-[#183247] font-semibold">
                      {item.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#718397] mt-1 leading-snug">{item.desc}</p>
                </button>
              ))}
            </div>
          </div>
        </motion.div>

        {/* Right Auth Form */}
        <motion.div
          initial={{ opacity: 0, x: 14 }}
          animate={{ opacity: 1, x: 0 }}
          className="lg:col-span-6 bg-[#FFFFFF] border border-[#DCE5EC] shadow-softCard rounded-2xl p-7 flex flex-col justify-center"
        >
          <div className="flex items-center gap-2 border-b border-[#DCE5EC] pb-3 mb-6">
            {(
              [
                ['login', 'Sign In'],
                ['register', 'Register'],
                ['forgot', 'Reset Password'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  setError('');
                  setInfo('');
                }}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition ${
                  mode === m
                    ? 'bg-[#078F91] text-[#FFFFFF]'
                    : 'text-[#718397] hover:text-[#183247] hover:bg-[#F4F7FA]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-[#D95F69]/10 border border-[#D95F69]/35 text-xs text-[#D95F69] font-medium">
              {error}
            </div>
          )}
          {info && (
            <div className="mb-4 p-3 rounded-lg bg-[#269B72]/10 border border-[#269B72]/35 text-xs text-[#269B72] font-medium">
              {info}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'login' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#183247] mb-1.5">Username or Email</label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-[#718397] absolute left-3 top-3" />
                    <input
                      required
                      value={usernameOrEmail}
                      onChange={(e) => setUsernameOrEmail(e.target.value)}
                      placeholder="admin@portpulse.io or admin"
                      className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-sm text-[#183247] focus:outline-none focus:border-[#078F91] focus:bg-[#FFFFFF]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#183247] mb-1.5">Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#718397] absolute left-3 top-3" />
                    <input
                      required
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-sm text-[#183247] focus:outline-none focus:border-[#078F91] focus:bg-[#FFFFFF]"
                    />
                  </div>
                </div>
              </>
            )}

            {mode === 'register' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#183247] mb-1">Full Name</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Capt. Priya Sharma"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-sm text-[#183247]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#183247] mb-1">Username</label>
                  <input
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="priya_ops"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-sm text-[#183247]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#183247] mb-1">Email</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="priya@fleet.io"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-sm text-[#183247]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#183247] mb-1">Organization</label>
                  <input
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="Coromandel Shipping"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-sm text-[#183247]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#183247] mb-1">Account Role</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-sm text-[#183247]"
                  >
                    <option value="shipping_operator">Shipping Operator</option>
                    <option value="viewer">Viewer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#183247] mb-1">Password</label>
                  <input
                    required
                    type="password"
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-sm text-[#183247]"
                  />
                </div>
              </div>
            )}

            {mode === 'forgot' && (
              <>
                <div>
                  <label htmlFor="reset-email" className="block text-xs font-medium text-[#183247] mb-1.5">Registered Email</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#718397] absolute left-3 top-3" />
                    <input
                      id="reset-email"
                      required={!resetToken}
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="operator@portpulse.io"
                      className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-sm text-[#183247]"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="reset-token" className="block text-xs font-medium text-[#183247] mb-1.5">
                    Signed Recovery Token (if received)
                  </label>
                  <input
                    id="reset-token"
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Optional signed recovery token"
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-sm text-[#183247] font-mono"
                  />
                </div>
                {resetToken.trim() && (
                  <div>
                    <label htmlFor="reset-new-pw" className="block text-xs font-medium text-[#183247] mb-1.5">New Password (min 8 chars)</label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-[#718397] absolute left-3 top-3" />
                      <input
                        id="reset-new-pw"
                        type="password"
                        minLength={8}
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Enter strong new password"
                        className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-[#F4F7FA] border border-[#DCE5EC] text-sm text-[#183247]"
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#078F91] hover:bg-[#183247] text-[#FFFFFF] font-semibold text-sm flex items-center justify-center gap-2 transition shadow-softCard"
            >
              {submitting
                ? 'Authenticating...'
                : mode === 'login'
                ? 'Sign In to PORT PULSE AI'
                : mode === 'register'
                ? 'Create Account'
                : 'Process Password Recovery'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="text-[11px] text-[#718397] mt-5 text-center">
            Salted PBKDF2-HMAC-SHA256 authentication with JWT role-based access control.
          </p>
        </motion.div>
      </div>
    </div>
  );
};
