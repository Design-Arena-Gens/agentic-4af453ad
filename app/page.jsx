"use client";
import { useEffect, useMemo, useRef, useState } from 'react';

const humanFileSize = (bytes) => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

const detectType = (contentType, url) => {
  if (contentType?.startsWith('image/')) return 'image';
  if (contentType?.startsWith('video/')) return 'video';
  if (contentType === 'application/pdf' || url.toLowerCase().endsWith('.pdf')) return 'pdf';
  if (contentType?.startsWith('text/') || /\.(txt|md|csv)$/i.test(url)) return 'text';
  return 'file';
};

export default function Home() {
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [progressMap, setProgressMap] = useState({});
  const [error, setError] = useState('');
  const [assistantUrl, setAssistantUrl] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    const saved = localStorage.getItem('assistantUrl') || '';
    setAssistantUrl(saved);
    refreshList();
  }, []);

  const refreshList = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/list', { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to list blobs');
      const data = await res.json();
      setFiles(data.map((b) => ({
        url: b.url,
        pathname: b.pathname,
        size: b.size,
        uploadedAt: b.uploadedAt,
        contentType: b.contentType,
        type: detectType(b.contentType, b.url),
      })));
    } catch (e) {
      console.error(e);
      setError(e.message || 'Error fetching list');
    } finally {
      setLoading(false);
    }
  };

  const onFilesSelected = async (fileList) => {
    setError('');
    const selected = Array.from(fileList);
    if (!selected.length) return;
    setLoading(true);
    try {
      for (const f of selected) {
        setProgressMap((m) => ({ ...m, [f.name]: { loaded: 0, total: f.size } }));
        await uploadFile(f, (loaded) => {
          setProgressMap((m) => ({ ...m, [f.name]: { loaded, total: f.size } }));
        });
      }
      await refreshList();
      setProgressMap({});
      if (inputRef.current) inputRef.current.value = '';
    } catch (e) {
      console.error(e);
      setError(e.message || 'Upload failed');
    } finally {
      setLoading(false);
    }
  };

  const uploadFile = async (file, onProgress) => {
    // Use fetch streaming upload to server route which pipes to Vercel Blob
    const res = await fetch(`/api/upload?filename=${encodeURIComponent(file.name)}`, {
      method: 'POST',
      headers: { 'content-type': file.type || 'application/octet-stream' },
      body: file,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || 'Upload error');
    }
    // No progress via fetch; keep finalization
    onProgress(file.size);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const dt = e.dataTransfer;
    if (dt?.files?.length) onFilesSelected(dt.files);
  };

  const handleSendToAssistant = async (file) => {
    if (!assistantUrl) {
      alert('Set Assistant Webhook URL first.');
      return;
    }
    try {
      const payload = {
        sourceUrl: file.url,
        filename: file.pathname.split('/').pop(),
        contentType: file.contentType,
        size: file.size,
        kind: file.type,
        uploadedAt: file.uploadedAt,
      };
      const res = await fetch(assistantUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Assistant webhook returned an error');
      alert('Sent to assistant.');
    } catch (e) {
      alert(e.message || 'Failed to send to assistant');
    }
  };

  return (
    <div className="container">
      <h1>Agentic Uploader</h1>
      <p className="sub">Upload videos, images, text, and PDFs. Connect to your assistant webhook.</p>

      <div
        className="dropzone"
        onDragOver={(e) => { e.preventDefault(); }}
        onDrop={handleDrop}
      >
        <p>Drag & drop files here, or select</p>
        <input ref={inputRef} type="file" multiple onChange={(e) => onFilesSelected(e.target.files)} />
      </div>

      {Object.keys(progressMap).length > 0 && (
        <div className="progress">
          {Object.entries(progressMap).map(([name, p]) => (
            <div key={name} className="progress-item">
              <span>{name}</span>
              <div className="bar">
                <div className="fill" style={{ width: `${Math.min(100, (p.loaded / p.total) * 100)}%` }} />
              </div>
              <span className="small">{humanFileSize(p.loaded)} / {humanFileSize(p.total)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="assistant">
        <label>Assistant Webhook URL</label>
        <input
          type="url"
          placeholder="https://your-assistant-node.example.com/webhook"
          value={assistantUrl}
          onChange={(e) => setAssistantUrl(e.target.value)}
          onBlur={() => localStorage.setItem('assistantUrl', assistantUrl)}
        />
        <button onClick={() => localStorage.setItem('assistantUrl', assistantUrl)}>Save</button>
      </div>

      <div className="actions">
        <button onClick={refreshList} disabled={loading}>{loading ? 'Refreshing...' : 'Refresh List'}</button>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="grid">
        {files.map((f) => (
          <div key={f.url} className="card">
            <div className="preview">
              {f.type === 'image' && <img src={f.url} alt={f.pathname} />}
              {f.type === 'video' && <video src={f.url} controls />}
              {f.type === 'pdf' && (
                <iframe src={`${f.url}#view=fitH`} title={f.pathname} />
              )}
              {f.type === 'text' && (
                <iframe src={f.url} title={f.pathname} />
              )}
              {f.type === 'file' && (
                <div className="file-fallback">
                  <span>File</span>
                </div>
              )}
            </div>
            <div className="meta">
              <div className="name" title={f.pathname}>{f.pathname.split('/').pop()}</div>
              <div className="details">{f.contentType || 'unknown'} ? {humanFileSize(f.size)}</div>
            </div>
            <div className="buttons">
              <button onClick={() => navigator.clipboard.writeText(f.url)}>Copy URL</button>
              <a className="btn" href={f.url} target="_blank" rel="noreferrer">Open</a>
              <button onClick={() => handleSendToAssistant(f)}>Send to Assistant</button>
            </div>
          </div>
        ))}
      </div>

      <footer>
        <span>Storage powered by Vercel Blob. Files are public by URL.</span>
      </footer>

      <style jsx>{`
        .container { max-width: 960px; margin: 40px auto; padding: 0 16px; }
        h1 { font-size: 28px; margin: 0 0 8px; }
        .sub { color: #666; margin-bottom: 16px; }
        .dropzone { border: 2px dashed #bbb; padding: 20px; border-radius: 10px; margin-bottom: 16px; text-align: center; }
        .dropzone input { margin-top: 8px; }
        .assistant { display: grid; grid-template-columns: 1fr auto; gap: 8px; align-items: center; margin: 12px 0 20px; }
        .assistant label { grid-column: 1 / -1; color: #444; }
        .assistant input { padding: 10px; border: 1px solid #ddd; border-radius: 8px; }
        .assistant button { padding: 10px 14px; border: 1px solid #ddd; background: #fafafa; border-radius: 8px; cursor: pointer; }
        .actions { margin: 8px 0 20px; }
        .actions button { padding: 10px 14px; border: 1px solid #ddd; background: #fafafa; border-radius: 8px; cursor: pointer; }
        .error { background: #ffe0e0; border: 1px solid #ffb3b3; color: #a00; padding: 10px; border-radius: 8px; margin-bottom: 12px; }
        .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; }
        .card { border: 1px solid #eee; border-radius: 12px; overflow: hidden; display: flex; flex-direction: column; }
        .preview { height: 180px; background: #f8f8f8; display: grid; }
        .preview img, .preview video, .preview iframe { width: 100%; height: 100%; object-fit: contain; border: 0; }
        .file-fallback { display: grid; place-items: center; color: #555; }
        .meta { padding: 10px 12px; border-top: 1px solid #f0f0f0; }
        .name { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .details { color: #666; font-size: 12px; }
        .buttons { display: flex; gap: 8px; padding: 10px 12px; border-top: 1px solid #f0f0f0; }
        .buttons .btn, .buttons button { padding: 8px 10px; border: 1px solid #ddd; background: #fff; border-radius: 8px; cursor: pointer; text-decoration: none; color: inherit; }
        footer { margin: 24px 0; color: #777; font-size: 12px; text-align: center; }
      `}</style>
    </div>
  );
}
