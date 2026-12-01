import React from 'react';

export interface PasswordStrengthBarProps {
  readonly password: string;
  readonly className?: string;
}

interface StrengthInfo {
  readonly level: 0 | 1 | 2 | 3;
  readonly label: string;
  readonly barClass: string;
  readonly textClass: string;
}

function evaluateStrength(password: string): StrengthInfo {
  if (!password) {
    return { level: 0, label: '', barClass: '', textClass: 'text-muted' };
  }
  if (password.length < 6) {
    return {
      level: 1,
      label: '弱',
      barClass: 'bg-status-danger',
      textClass: 'text-status-danger',
    };
  }
  let kinds = 0;
  if (/[a-z]/.test(password)) kinds += 1;
  if (/[A-Z]/.test(password)) kinds += 1;
  if (/\d/.test(password)) kinds += 1;
  if (/[^a-zA-Z0-9]/.test(password)) kinds += 1;

  if (kinds >= 3 || (kinds >= 2 && password.length >= 10)) {
    return {
      level: 3,
      label: '强',
      barClass: 'bg-status-public',
      textClass: 'text-status-public',
    };
  }
  if (kinds >= 2 || password.length >= 10) {
    return {
      level: 2,
      label: '中',
      barClass: 'bg-status-warn',
      textClass: 'text-status-warn',
    };
  }
  return {
    level: 1,
    label: '弱',
    barClass: 'bg-status-danger',
    textClass: 'text-status-danger',
  };
}

export const PasswordStrengthBar: React.FC<Readonly<PasswordStrengthBarProps>> = ({
  password,
  className = '',
}) => {
  if (!password) return null;
  const { level, label, barClass, textClass } = evaluateStrength(password);

  return (
    <div className={`mt-2 ${className}`}>
      <div className="flex items-center gap-1.5">
        {[1, 2, 3].map((step) => (
          <span
            key={step}
            className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
              step <= level ? barClass : 'bg-hairline'
            }`}
          />
        ))}
      </div>
      <div className="mt-1 flex items-center justify-between text-[11px]">
        <span className="text-muted">仅作安全参考，6–32 位即可</span>
        <span className={`font-medium ${textClass}`}>强度：{label}</span>
      </div>
    </div>
  );
};
