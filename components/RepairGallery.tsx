"use client";
import { useState } from "react";
import Dialog from "./Dialog";

const isVideo = (url: string) => /\.(mp4|mov|webm|m4v|ogv|3gp)(?:\?|$)/i.test(url);

export default function RepairGallery({ urls, title, cover = false }: { urls: string[]; title: string; cover?: boolean }) {
  const [active, setActive] = useState<number | null>(null);
  if (!urls?.length) return null;
  function move(direction: number) {
    setActive(index => index === null ? null : (index + direction + urls.length) % urls.length);
  }
  return <>
    <div className={cover ? "repair-gallery repair-gallery-cover" : "repair-gallery"} aria-label={"Photos and videos: " + title}>
      {(cover ? urls.slice(0, 1) : urls).map((url, index) => <button type="button" className="repair-thumbnail" key={url + index} onClick={() => setActive(index)} aria-label={`Enlarge ${isVideo(url) ? "video" : "photo"} ${index + 1}: ${title}`}>
        {isVideo(url) ? <><video src={url} preload="metadata" muted playsInline aria-hidden="true"/><span className="repair-video-label">▶ Video</span></> : <img src={url} alt={`Repair photo ${index + 1}`} loading="lazy"/>}
        <span className="repair-thumbnail-number">{index + 1}</span>
      </button>)}
    </div>
    {!cover && <p className="repair-gallery-hint">Tap a photo to enlarge</p>}
    {active !== null && <Dialog title={title} onClose={() => setActive(null)}>
      <div className="repair-viewer" onKeyDown={event => {
        if (event.target instanceof HTMLVideoElement) return;
        if (event.key === "ArrowLeft") { event.preventDefault(); move(-1); }
        if (event.key === "ArrowRight") { event.preventDefault(); move(1); }
      }}>
        {isVideo(urls[active]) ? <video key={urls[active]} src={urls[active]} controls playsInline preload="metadata"/> : <img src={urls[active]} alt={`${title} — photo ${active + 1}`}/>}
        <div className="repair-viewer-controls">
          {urls.length > 1 && <button type="button" onClick={() => move(-1)} aria-label="Previous photo or video">← Previous</button>}
          <span role="status" aria-live="polite">{active + 1} of {urls.length}</span>
          {urls.length > 1 && <button type="button" onClick={() => move(1)} aria-label="Next photo or video">Next →</button>}
        </div>
      </div>
    </Dialog>}
  </>;
}
