import React from 'react';

export function StatCard({ icon, label, value, tone = 'blue', suffix }) {
  const tones = {
    blue: { bg: 'var(--primary-soft)', color: 'var(--primary)' },
    green: { bg: 'var(--success-soft)', color: 'var(--success)' },
    red: { bg: 'var(--danger-soft)', color: 'var(--danger)' },
    orange: { bg: 'var(--warning-soft)', color: 'var(--warning)' },
    gray: { bg: 'var(--surface-2)', color: 'var(--text-muted)' },
  };
  const t = tones[tone] || tones.blue;
  return (
    <div className="stat-card">
      <div className="stat-icon" style={{ background: t.bg, color: t.color }}>{icon}</div>
      <div>
        <div className="stat-value">{value}{suffix && <small style={{ color: 'var(--text-muted)', fontSize: 14 }}> {suffix}</small>}</div>
        <div className="stat-label">{label}</div>
      </div>
    </div>
  );
}
