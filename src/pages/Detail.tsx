import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { Episode, MediaType, SeasonDetail, SubjectDetail } from '../api/types';
import MediaCard from '../components/MediaCard';
import Spinner from '../components/Spinner';
import { useHref } from '../i18n/useHref';
import { inLibrary, toggleLibrary } from '../lib/library';

function EpisodeRow({
  episode,
  href,
  season,
  titleId
}: {
  episode: Episode;
  href: (path: string) => string;
  season: number;
  titleId: string;
}) {
  return (
    <Link
      to={href(`/watch/tv/${titleId}?season=${season}&episode=${episode.number}`)}
      className="group flex gap-3 rounded-2xl border border-white/5 bg-white/[0.02] p-2 transition hover:border-white/15 hover:bg-white/[0.05]"
    >
      <div className="relative aspect-video w-32 shrink-0 overflow-hidden rounded-xl bg-ink-800">
        {episode.still ? (
          <img src={episode.still} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="grid h-full place-items-center text-xs text-white/25">{episode.number}</div>
        )}
        <div className="absolute inset-0 grid place-items-center bg-black/40 opacity-0 transition group-hover:opacity-100">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-white text-ink-950">▶</span>
        </div>
      </div>
      <div className="min-w-0 flex-1 space-y-1 py-1">
        <div className="flex items-baseline gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-widest text-white/35">
            E{String(episode.number).padStart(2, '0')}
          </span>
          <p className="truncate text-sm font-medium text-white/90">{episode.name}</p>
        </div>
        <p className="text-[11px] text-white/35">
          {[episode.runtime ? `${episode.runtime} min` : null, episode.airDate, episode.rating ? `★ ${episode.rating}` : null]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {episode.overview ? (
          <p className="line-clamp-2 text-xs leading-relaxed text-white/50">{episode.overview}</p>
        ) : null}
      </div>
    </Link>
  );
}

export default function Detail() {
  const { type, id } = useParams();
  const href = useHref();
  const mediaType: MediaType = type === 'tv' ? 'tv' : 'movie';

  const [detail, setDetail] = useState<SubjectDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [season, setSeason] = useState<number | null>(null);
  const [guide, setGuide] = useState<SeasonDetail | null>(null);
  const [guideError, setGuideError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setDetail(null);
    setError(null);
    setGuide(null);
    setSeason(null);
    api
      .subject(mediaType, id, controller.signal)
      .then((data) => {
        setDetail(data);
        setSaved(inLibrary(data.type, data.id));
        // Season 0 is "Specials"; open the first real season instead.
        const first = data.seasons.find((item) => item.episodes > 0 && item.number > 0) ?? data.seasons[0];
        if (data.type === 'tv' && first) setSeason(first.number);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') setError(err.message);
      });
    return () => controller.abort();
  }, [mediaType, id]);

  useEffect(() => {
    if (!id || season === null) return;
    const controller = new AbortController();
    setGuide(null);
    setGuideError(null);
    api
      .season(id, season, controller.signal)
      .then(setGuide)
      .catch((err) => {
        if (err.name !== 'AbortError') setGuideError(err.message);
      });
    return () => controller.abort();
  }, [id, season]);

  const handleToggle = useCallback(() => {
    if (!detail) return;
    setSaved(
      toggleLibrary({
        id: detail.id,
        type: detail.type,
        title: detail.title,
        poster: detail.poster,
        year: detail.year,
        rating: detail.rating
      })
    );
  }, [detail]);

  // The first real season is not always season 1 (specials and gaps exist),
  // and Play follows whichever season is open in the guide.
  const firstSeason = detail?.seasons.find((item) => item.number > 0 && item.episodes > 0) ?? null;
  const playSeason = season ?? firstSeason?.number ?? null;

  const playHref = useMemo(() => {
    if (!detail) return href('/');
    if (detail.type === 'tv' && playSeason !== null) {
      return href(`/watch/tv/${detail.id}?season=${playSeason}&episode=1`);
    }
    return href(`/watch/${detail.type}/${detail.id}`);
  }, [detail, playSeason, href]);

  if (error) return <p className="px-5 py-10 text-sm text-hype-400 sm:px-8">{error}</p>;
  if (!detail) return <Spinner label="Loading title" />;

  return (
    <div className="pb-16">
      <div className="relative">
        <div className="h-[46vh] min-h-[300px] w-full overflow-hidden">
          {detail.backdrop ? (
            <img src={detail.backdrop} alt="" className="h-full w-full object-cover opacity-70" />
          ) : (
            <div className="h-full w-full bg-ink-800" />
          )}
          <div className="absolute inset-0 scrim-b" />
        </div>
      </div>

      {/* relative keeps the title block above the positioned backdrop/scrim */}
      <div className="relative mx-auto -mt-32 max-w-6xl px-5 sm:px-8">
        <div className="flex flex-col gap-6 sm:flex-row">
          {detail.poster ? (
            <img
              src={detail.poster}
              alt={detail.title}
              className="h-[270px] w-[180px] shrink-0 rounded-2xl object-cover ring-1 ring-white/10"
            />
          ) : null}

          <div className="space-y-4">
            <div className="space-y-1">
              <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{detail.title}</h1>
              <p className="text-xs uppercase tracking-widest text-white/40">
                {detail.type === 'tv' ? 'Series' : 'Film'}
                {detail.year ? ` · ${detail.year}` : ''}
                {detail.runtime ? ` · ${detail.runtime} min` : ''}
                {detail.rating ? ` · ${detail.rating.toFixed(1)}` : ''}
              </p>
            </div>

            {detail.tagline ? <p className="text-sm italic text-white/50">{detail.tagline}</p> : null}
            <p className="max-w-2xl text-sm leading-relaxed text-white/70">{detail.overview}</p>

            <div className="flex flex-wrap gap-2">
              {detail.genres.map((genre) => (
                <span key={genre} className="rounded-full bg-white/5 px-3 py-1 text-[11px] text-white/60">
                  {genre}
                </span>
              ))}
            </div>

            <div className="flex gap-2 pt-1">
              <Link to={playHref} className="btn-primary">
                {detail.type === 'tv' && playSeason !== null ? `Play S${playSeason} E1` : 'Play'}
              </Link>
              <button type="button" onClick={handleToggle} className="btn-ghost">
                {saved ? 'In my list ✓' : 'Add to list'}
              </button>
            </div>
          </div>
        </div>

        {detail.type === 'tv' && detail.seasons.length ? (
          <section className="mt-10 space-y-4">
            <h2 className="text-lg font-semibold tracking-tight">Episodes</h2>
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
              {detail.seasons.map((item) => (
                <button
                  key={item.number}
                  type="button"
                  onClick={() => setSeason(item.number)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition ${
                    season === item.number ? 'bg-white text-ink-950' : 'bg-white/5 text-white/60 hover:text-white'
                  }`}
                >
                  {item.number === 0 ? 'Specials' : `S${item.number}`} · {item.episodes}
                </button>
              ))}
            </div>

            {guideError ? (
              <p className="text-sm text-hype-400">{guideError}</p>
            ) : !guide ? (
              <Spinner label="Loading episodes" />
            ) : (
              <div className="grid gap-2 lg:grid-cols-2">
                {guide.episodes.map((episode) => (
                  <EpisodeRow
                    key={episode.number}
                    episode={episode}
                    href={href}
                    season={guide.season}
                    titleId={detail.id}
                  />
                ))}
              </div>
            )}
          </section>
        ) : null}

        {detail.cast.length ? (
          <section className="mt-10 space-y-3">
            <h2 className="text-lg font-semibold tracking-tight">Cast</h2>
            <div className="no-scrollbar flex gap-3 overflow-x-auto pb-2">
              {detail.cast.map((member) => (
                <Link key={member.id} to={href(`/actor/${member.id}`)} className="w-[110px] shrink-0 space-y-2">
                  <div className="aspect-square overflow-hidden rounded-full bg-ink-800 ring-1 ring-white/10">
                    {member.photo ? (
                      <img src={member.photo} alt={member.name} className="h-full w-full object-cover" />
                    ) : null}
                  </div>
                  <div>
                    <p className="truncate text-xs font-medium text-white/80">{member.name}</p>
                    {member.role ? <p className="truncate text-[10px] text-white/40">{member.role}</p> : null}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {detail.similar.length ? (
          <section className="mt-10 space-y-3">
            <h2 className="text-lg font-semibold tracking-tight">More like this</h2>
            <div className="no-scrollbar flex gap-3 overflow-x-auto pb-2">
              {detail.similar.map((item) => (
                <div key={`${item.type}-${item.id}`} className="w-[140px] shrink-0">
                  <MediaCard item={item} />
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
