import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function Pagination({ total, page, limit, onChange }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages <= 1) return null;
  return (
    <div className="pagination">
      <button className="btn btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}><ChevronLeft size={16} /></button>
      <span style={{ fontSize: 13 }}>Page {page} of {pages} ({total} records)</span>
      <button className="btn btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}><ChevronRight size={16} /></button>
    </div>
  );
}
