import { useEffect, useRef } from 'react';
import Hls from 'hls.js';
import { mediaHeaders } from '../api/client';
import type { PlaySource } from '../api/types';

interface Props {
  source: PlaySource;
  poster?: string | null;
  onFatal: (reason: string) => void;
}

type Cleanup = () => void;

/**
 * Dual-engine player. The engine is chosen from the source's playbackType plus
 * the runtime probe, and the signed play header is attached at the request
 * layer so it applies to the manifest and every segment.
 */
export default function HypePlayer({ source, poster, onFatal }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const headers = mediaHeaders(source);
    let cleanup: Cleanup = () => {};
    let cancelled = false;

    const attachHls = () => {
      if (Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          xhrSetup: (xhr) => {
            for (const [key, value] of Object.entries(headers)) xhr.setRequestHeader(key, value);
          }
        });
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal) onFatal(`hls:${data.type}:${data.details}`);
        });
        hls.loadSource(source.url);
        hls.attachMedia(video);
        cleanup = () => hls.destroy();
        return;
      }
      // Safari and iOS play HLS natively, but native playback cannot carry a
      // custom header, so the signed edge must accept the cookie form instead.
      video.src = source.url;
      cleanup = () => {
        video.removeAttribute('src');
        video.load();
      };
      if (Object.keys(headers).length) onFatal('hls:native:header_unsupported');
    };

    const attachDash = async () => {
      const mod: any = await import('dashjs');
      if (cancelled) return;
      const factory = mod.default ?? mod;
      const player = factory.MediaPlayer().create();
      if (Object.keys(headers).length) {
        player.extend('RequestModifier', () => ({
          modifyRequestHeader: (xhr: XMLHttpRequest) => {
            for (const [key, value] of Object.entries(headers)) xhr.setRequestHeader(key, value);
            return xhr;
          },
          modifyRequestURL: (url: string) => url
        }));
      }
      player.on('error', (e: { error?: { message?: string } }) => onFatal(`dash:${e?.error?.message ?? 'error'}`));
      player.initialize(video, source.url, true);
      cleanup = () => player.reset();
    };

    if (source.playbackType === 'dash') void attachDash();
    else attachHls();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [source, onFatal]);

  return (
    <div className="relative overflow-hidden rounded-3xl bg-black ring-1 ring-white/10">
      <video
        ref={videoRef}
        poster={poster ?? undefined}
        controls
        playsInline
        autoPlay
        muted
        className="aspect-video w-full bg-black"
      />
      <div className="pointer-events-none absolute left-4 top-4 rounded-full bg-black/60 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-white/70 backdrop-blur">
        {source.format} · {source.resolutions}
      </div>
    </div>
  );
}
