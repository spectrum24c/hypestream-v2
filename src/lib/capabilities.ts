/**
 * Runtime capability probe. The same shape the reference player derives before
 * choosing an engine: MSE availability, DASH per-codec support, and decode
 * smoothness from MediaCapabilities.
 */
export interface CodecProbe {
  typeSupported: boolean;
  decodable: boolean | null;
  smooth: boolean | null;
  powerEfficient: boolean | null;
  contentType: string | null;
}

export interface Capabilities {
  mse: boolean;
  hlsNative: boolean;
  dashH264: boolean;
  dashH265: boolean;
  dashAV1: boolean;
  dashAudio: boolean;
  h264: CodecProbe;
  h265: CodecProbe;
  av1: CodecProbe;
  audio: CodecProbe;
}

const CODECS: Record<'h264' | 'h265' | 'av1' | 'audio', string> = {
  h264: 'video/mp4; codecs="avc1.640028"',
  h265: 'video/mp4; codecs="hvc1.2.4.L120.B0"',
  av1: 'video/mp4; codecs="av01.0.08M.08"',
  audio: 'audio/mp4; codecs="mp4a.40.2"'
};

const EMPTY: CodecProbe = {
  typeSupported: false,
  decodable: null,
  smooth: null,
  powerEfficient: null,
  contentType: null
};

export async function probeCapabilities(): Promise<Capabilities> {
  const mse = typeof window !== 'undefined' && 'MediaSource' in window;
  const native = document.createElement('video');
  const hlsNative = !!native.canPlayType('application/vnd.apple.mpegurl');

  const result: Capabilities = {
    mse,
    hlsNative,
    dashH264: false,
    dashH265: false,
    dashAV1: false,
    dashAudio: false,
    h264: { ...EMPTY },
    h265: { ...EMPTY },
    av1: { ...EMPTY },
    audio: { ...EMPTY }
  };

  const typeSupported = (contentType: string) => {
    try {
      return mse && MediaSource.isTypeSupported(contentType);
    } catch {
      return false;
    }
  };

  for (const key of Object.keys(CODECS) as (keyof typeof CODECS)[]) {
    const contentType = CODECS[key];
    const probe: CodecProbe = { ...EMPTY, typeSupported: typeSupported(contentType), contentType };
    if (mse) result[key] = probe;
  }

  if ('mediaCapabilities' in navigator) {
    const queries = (Object.keys(CODECS) as (keyof typeof CODECS)[]).map(async (key) => {
      const contentType = CODECS[key];
      const [type, codecs] = contentType.split('; codecs=');
      try {
        const info = await navigator.mediaCapabilities.decodingInfo({
          type: 'media-source',
          video:
            key === 'audio'
              ? undefined
              : {
                  contentType: type,
                  width: 1920,
                  height: 1080,
                  bitrate: 8_000_000,
                  framerate: 30
                },
          audio: { contentType: `audio/mp4; codecs=${codecs}`, channels: '2', bitrate: 128_000, samplerate: 48000 }
        } as MediaDecodingConfiguration);
        result[key] = { ...result[key], decodable: info.supported, smooth: info.smooth, powerEfficient: info.powerEfficient };
      } catch {
        /* capability query unsupported for this codec */
      }
    });
    await Promise.all(queries);
  }

  result.dashH264 = result.h264.typeSupported;
  result.dashH265 = result.h265.typeSupported;
  result.dashAV1 = result.av1.typeSupported;
  result.dashAudio = result.audio.typeSupported;

  return result;
}

/** Pick the first source the runtime can actually play. */
export function pickSource<T extends { playbackType: 'hls' | 'dash' }>(
  sources: T[],
  caps: Capabilities | null
): T | null {
  if (!sources.length) return null;
  const ordered = [...sources].sort((a, b) => {
    const score = (s: T) => (s.playbackType === 'dash' ? (caps?.dashH264 ? 2 : 0) : caps?.hlsNative || caps?.mse ? 1 : 0);
    return score(b) - score(a);
  });
  return ordered[0] ?? null;
}
