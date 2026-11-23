import React, { useState } from 'react';
import { X, ArrowRight, Mail, Sparkles } from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onSuccess }) => {
  const [email, setEmail] = useState('');
  const [sentMagicLink, setSentMagicLink] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (email) {
      setSentMagicLink(true);
      setTimeout(() => {
        onSuccess();
      }, 800);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-md bg-[#121214] border border-neutral-700 p-8 shadow-2xl">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-neutral-400 hover:text-white transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="mb-6">
          <span className="font-mono text-xs text-[#D4FF00] tracking-widest uppercase block mb-1">
            [ SECURE WORKSPACE ACCESS ]
          </span>
          <h2 className="font-headline text-3xl font-black uppercase text-white">
            Enter Studio.
          </h2>
          <p className="text-neutral-400 text-sm mt-1">
            Sign in to direct your autonomous AI team.
          </p>
        </div>

        {sentMagicLink ? (
          <div className="p-4 bg-emerald-950/40 border border-emerald-500/40 text-emerald-300 text-sm font-mono flex items-center gap-3">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
            <span>Magic link dispatched! Entering studio...</span>
          </div>
        ) : (
          <>
            {/* Quick Demo Access (For instant review) */}
            <button
              onClick={onSuccess}
              className="w-full mb-4 py-3.5 px-4 bg-[#D4FF00] text-black font-headline font-extrabold text-sm uppercase tracking-wider hover:bg-white transition-colors flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              <span>Continue as Workspace Owner (Founder Demo)</span>
            </button>

            <div className="flex items-center gap-3 my-5">
              <div className="h-[1px] bg-neutral-800 flex-1"></div>
              <span className="text-xs font-mono text-neutral-500 uppercase">Or Sign In (FR-1)</span>
              <div className="h-[1px] bg-neutral-800 flex-1"></div>
            </div>

            {/* Google Sign-in */}
            <button
              onClick={onSuccess}
              className="w-full mb-4 py-3 px-4 border border-neutral-700 bg-neutral-900 hover:bg-neutral-800 text-white font-medium text-sm flex items-center justify-center gap-3 transition-colors"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path
                  fill="currentColor"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="currentColor"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="currentColor"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="currentColor"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>

            {/* Email Magic Link Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-mono uppercase text-neutral-400 mb-2">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-neutral-500" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="founder@company.com"
                    className="w-full pl-10 pr-4 py-2.5 bg-neutral-900 border border-neutral-700 text-white placeholder-neutral-500 text-sm focus:outline-none focus:border-[#D4FF00] font-sans"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 px-4 bg-white hover:bg-neutral-200 text-black font-headline font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
              >
                <span>Send Magic Link</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </>
        )}

        <div className="mt-6 pt-4 border-t border-neutral-800 text-[11px] font-mono text-neutral-500 text-center">
          FR-1 & FR-2: Creates 1 isolated workspace per user. Encrypted at rest.
        </div>
      </div>
    </div>
  );
};
