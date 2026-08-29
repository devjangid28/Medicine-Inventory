import React, { useState, useRef } from 'react';
import toast from 'react-hot-toast';
import { Upload, Download, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import api from '../api';

export default function ImportData() {
  const fileRef = useRef(null);
  const [preview, setPreview] = useState(null);
  const [committed, setCommitted] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [updateExisting, setUpdateExisting] = useState(false);
  const [dragging, setDragging] = useState(false);

  const handleFile = file => {
    if (!file) return;
    const dt = new DataTransfer();
    dt.items.add(file);
    fileRef.current.files = dt.files;
    onFile({ target: fileRef.current });
  };

  const downloadTemplate = async () => {
    const r = await api.get('/import/template', { responseType: 'blob' });
    const url = URL.createObjectURL(r.data);
    const a = document.createElement('a');
    a.href = url; a.download = 'pharmacy_import_template.xlsx'; a.click();
    URL.revokeObjectURL(url);
  };

  const onFile = async e => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    setCommitted(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('update', String(updateExisting));
      const { data } = await api.post('/import/excel', fd);
      setPreview(data);
      if (data.mode === 'commit') setCommitted(data);
    } catch (err) { toast.error(err.response?.data?.error || 'Import failed'); }
    setUploading(false);
  };

  const commit = async () => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', fileRef.current.files[0]);
      fd.append('mode', 'commit');
      fd.append('update', String(updateExisting));
      const { data } = await api.post('/import/excel', fd);
      setCommitted(data);
      setPreview(null);
      toast.success('Import completed');
    } catch (err) { toast.error(err.response?.data?.error || 'Import failed'); }
    setUploading(false);
  };

  return (
    <div>
      <div className="panel-header">
        <h2>Excel Import</h2>
        <button className="btn" onClick={downloadTemplate}><Download size={16} /> Download Template</button>
      </div>

      <div className="card card-pad">
        <h3 style={{ marginTop: 0 }}>Bulk Upload Medicine Stock</h3>
        <p style={{ color: 'var(--text-muted)', maxWidth: 640 }}>
          Upload an Excel file to add medicines and their batches (stock) in bulk. The system validates dates (DD/MM/YYYY),
          numbers, mandatory fields, duplicate batch numbers, and rejects already-expired batches before importing.
        </p>
        <div className="flex" style={{ marginBottom: 14 }}>
          <label className="form-group" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={updateExisting} onChange={e => setUpdateExisting(e.target.checked)} />
            Update existing medicines with new data
          </label>
        </div>
        <div className="flex" style={{ marginBottom: 14 }}>
          <label
            className={`dropzone ${dragging ? 'drag' : ''}`}
            onDragOver={e => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={e => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files[0]); }}
            style={{ width: '100%' }}
          >
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={onFile} disabled={uploading} hidden />
            <div className="dz-icon"><Upload size={24} /></div>
            <div>
              <strong>Drag &amp; drop your Excel file here</strong><br />
              <small>or click to browse &nbsp;·&nbsp; .xlsx, .xls, .csv</small>
            </div>
          </label>
        </div>
        <div className="flex" style={{ gap: 12 }}>
          <button className="btn btn-primary" onClick={() => fileRef.current.click()} disabled={uploading}>
            <Upload size={16} /> {uploading ? 'Processing…' : 'Upload & Validate'}
          </button>
        </div>
      </div>

      {preview && !committed && (
        <div className="card card-pad mt">
          <div className="card-title">
            Validation Preview
            <div className="flex">
              <span className="pill pill-green"><CheckCircle2 size={13} /> {preview.valid} valid</span>
              <span className={`pill ${preview.invalid > 0 ? 'pill-red' : 'pill-gray'}`}><XCircle size={13} /> {preview.invalid} errors</span>
              {preview.invalid === 0 && <button className="btn btn-primary btn-sm" onClick={commit} disabled={uploading}>Proceed to Import</button>}
            </div>
          </div>
          <div className="table-wrap preview-table" style={{ maxHeight: 440, overflowY: 'auto' }}>
            <table>
              <thead><tr><th>Row</th><th>Medicine</th><th>Batch</th><th>Expiry</th><th className="num">Qty</th><th className="num">Cost</th><th className="num">MRP</th><th>Status</th><th>Errors</th></tr></thead>
              <tbody>
                {preview.rows.map((r, i) => (
                  <tr key={i} className={r.errors.length ? 'row-error' : ''}>
                    <td>{r.row_number}</td>
                    <td style={{ fontWeight: 600 }}>{r.medicine_name}</td>
                    <td>{r.batch_number || <span style={{ color: 'var(--text-faint)' }}>—</span>}</td>
                    <td>{r.expiry_date || '—'}</td>
                    <td className="num">{r.qty}</td>
                    <td className="num">{r.purchase_price}</td>
                    <td className="num">{r.selling_price}</td>
                    <td>{r.valid
                      ? <span className="status-ok"><CheckCircle2 size={14} /> OK</span>
                      : <span className="status-err"><XCircle size={14} /> Error</span>}</td>
                    <td>{r.errors.map((e, j) => <span key={j} className="err-chip">{e}</span>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {committed && (
        <div className="card card-pad mt">
          <div className="card-title">Import Summary</div>
          <div className="summary-grid">
            <div className="summary-tile"><div className="v" style={{ color: 'var(--success)' }}>{committed.imported}</div><div className="l">New batches imported</div></div>
            <div className="summary-tile"><div className="v">{committed.updatedCount}</div><div className="l">Medicines updated</div></div>
            <div className="summary-tile"><div className="v" style={{ color: 'var(--danger)' }}>{committed.invalid}</div><div className="l">Rows failed</div></div>
          </div>
          {committed.invalid_rows && committed.invalid_rows.length > 0 && (
            <div className="result-banner result-error mt">
              <b>Failed rows:</b>
              <ul style={{ margin: '8px 0 0' }}>
                {committed.invalid_rows.map((r, i) => <li key={i} style={{ fontSize: 13 }}>Row {r.row_number} ({r.medicine_name}): {r.errors.join('; ')}</li>)}
              </ul>
            </div>
          )}
          <button className="btn mt" onClick={() => { setPreview(null); setCommitted(null); }}>Import Another File</button>
        </div>
      )}
    </div>
  );
}
