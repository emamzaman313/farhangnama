"use client";

import { ArrowLeft, Check, Copy, QrCode, Share2, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";

export function QrModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [url, setUrl] = useState("https://farhangnama.vercel.app/#feed");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) setUrl(window.location.origin + "/#feed");
  }, [open]);

  if (!open) return null;
  const copy = async () => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="modal-scrim" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="qr-modal modal-panel" role="dialog" aria-modal="true" aria-labelledby="qr-title">
        <button className="modal-close icon-button" type="button" aria-label="بستن" onClick={onClose}><X size={18} /></button>
        <span className="modal-kicker"><QrCode size={15} /> از تراکت تا روایت</span>
        <h2 id="qr-title">یک اسکن تا دیدنِ قصه‌ها</h2>
        <p>این کد را کنار تراکت‌های فرهنگی چاپ کن؛ مهمان‌ها مستقیم به فید روایت‌ها می‌رسند.</p>
        <div className="qr-code-wrap">
          <QRCodeSVG value={url} size={212} bgColor="transparent" fgColor="currentColor" level="H" includeMargin />
          <span className="qr-center-stamp"><Flower2Icon /></span>
        </div>
        <div className="qr-url" dir="ltr">{url}</div>
        <div className="qr-actions">
          <button className="button button-secondary" type="button" onClick={() => void copy()}>{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? "کپی شد" : "کپی پیوند"}</button>
          <button className="button button-primary" type="button" onClick={() => {
            if (navigator.share) void navigator.share({ title: "فرهنگ‌نما", url });
            else void copy();
          }}><Share2 size={16} /> اشتراک‌گذاری <ArrowLeft size={16} /></button>
        </div>
      </section>
    </div>
  );
}

function Flower2Icon() {
  return <span className="qr-flower">✳</span>;
}
