import React from 'react';
import { Sun, Moon, SlidersHorizontal, X, PhoneCall } from 'lucide-react';
import type { ThemeMode } from '../types/matcare';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  themeMode: ThemeMode;
  brightness: number;
  onChangeTheme: (mode: ThemeMode) => void;
  onChangeBrightness: (value: number) => void;
  emergencyPhone?: string;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  themeMode,
  brightness,
  onChangeTheme,
  onChangeBrightness,
  emergencyPhone,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-[#1C1217] border border-rose-200 dark:border-rose-900/60 rounded-2xl p-6 shadow-xl">
        <div className="flex items-center justify-between pb-4 border-b border-rose-100 dark:border-rose-900/40">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5 text-[#D6286E]" />
            <h2 id="settings-modal-title" className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
              Display & Comfort Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 rounded-lg text-[#6B4E5C] dark:text-[#CBB5C0] hover:bg-rose-50 dark:hover:bg-[#2A1921] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="py-5 space-y-6">
          <div>
            <p className="text-sm font-semibold text-[#23141B] dark:text-[#FAF2F5] mb-1">Appearance Mode</p>
            <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] mb-3">
              Switch between crisp Bright Mode for daytime clarity and gentle Dark Mode for night rest.
            </p>
            <div className="grid grid-cols-2 gap-2 p-1 bg-rose-50/80 dark:bg-[#2A1921] rounded-xl border border-rose-100 dark:border-rose-900/40">
              <button
                type="button"
                onClick={() => onChangeTheme('light')}
                className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  themeMode === 'light'
                    ? 'bg-white text-[#9D174D] shadow-xs border border-rose-200'
                    : 'text-[#6B4E5C] dark:text-[#CBB5C0] hover:text-[#23141B] dark:hover:text-white'
                }`}
              >
                <Sun className="w-4 h-4" />
                Bright Mode
              </button>
              <button
                type="button"
                onClick={() => onChangeTheme('dark')}
                className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  themeMode === 'dark'
                    ? 'bg-[#D6286E] text-white shadow-xs'
                    : 'text-[#6B4E5C] dark:text-[#CBB5C0] hover:text-[#23141B] dark:hover:text-white'
                }`}
              >
                <Moon className="w-4 h-4" />
                Dark Mode
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-rose-100 dark:border-rose-900/40">
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="brightness-range" className="text-sm font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                Screen Brightness
              </label>
              <span className="font-mono-nums text-sm font-semibold text-[#D6286E] dark:text-[#F472B6]">
                {brightness}%
              </span>
            </div>
            <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] mb-3">
              Lower screen brightness to reduce eye strain during late-night check-ins or kick counting.
            </p>
            <input
              id="brightness-range"
              type="range"
              min={50}
              max={100}
              step={5}
              value={brightness}
              onChange={(e) => onChangeBrightness(Number(e.target.value))}
              className="w-full accent-[#D6286E] cursor-pointer"
            />
            <div className="flex justify-between text-xs text-[#7D606E] dark:text-[#B59AA7] mt-1 font-mono-nums">
              <span>50% Dimmed</span>
              <span>75% Soft</span>
              <span>100% Full</span>
            </div>
          </div>

          <div className="pt-4 border-t border-rose-100 dark:border-rose-900/40 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[#23141B] dark:text-[#FAF2F5]">Emergency Quick Dial</p>
              <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0]">
                {emergencyPhone ? `Saved Contact: ${emergencyPhone}` : 'Local Emergency Services: 911 / 112 / 999'}
              </p>
            </div>
            <a
              href={`tel:${emergencyPhone || '911'}`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors whitespace-nowrap shrink-0"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              Call Now
            </a>
          </div>
        </div>

        <div className="pt-4 border-t border-rose-100 dark:border-rose-900/40 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-[#D6286E] text-white text-sm font-semibold hover:bg-[#B91C5C] transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
