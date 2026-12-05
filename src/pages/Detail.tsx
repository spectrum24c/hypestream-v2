import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { Episode, MediaType, SeasonDetail, SubjectDetail } from '../api/types';
import Icon from '../components/Icon';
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
      className="group flex gap-4 border-t border-paper/10 py-4 first:border-t-0 hover:bg-paper/[0.03]"
    >
      <div className="print aspect-video w-32 shrink-0 self-start">
        {episode.still ? (
          <img src={episode.still} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="grid h-full place-items-center text-xs tabular-nums text-mist-600">{episode.number}</div>
        )}
        <div className="absolute inset-0 grid place-items-center bg-ink-950/45 opacity-0 transition-opacity group-hover:opacity-100">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-paper text-ink-950">
            <Icon name="play" className="ml-0.5 h-3.5 w-3.5" />
          </span>
        </div>
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-baseline gap-3">
          <span className="font-display text-[15px] leading-none tabular-nums text-lamp-300">
            E{String(episode.number).padStart(2, '0')}
          </span>
          <p className="truncate text-[14px] font-medium text-paper">{episode.name}</p>
        </div>
        <p className="text-xs text-mist-600">
          {[
            episode.runtime ? `${episode.runtime} min` : null,
            episode.airDate,
            episode.rating ? `${episode.rating} rating` : null
          ]
            .filter(Boolean)
            .join(', ')}
        </p>
        {episode.overview ? (
          <p className="line-clamp-2 text-[13px] leading-6 text-mist-400">{episode.overview}</p>
        ) : null}
      </div>
    </Link>
  );
}

export default function Detail() {
  const { type, id } = useParams();
  const href = useHref();
  const mediaType: MediaType = type === 'tv' ? 'tv' : type === 'archive' ? 'archive' : 'movie';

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

  if (error) return <p className="px-5 py-10 text-sm text-danger sm:px-8">{error}</p>;
  if (!detail) return <Spinner label="Loading title" />;

  // A title with no backdrop gets no empty band: the page starts at the poster.
  const hasBackdrop = Boolean(detail.backdrop);

  return (
    <div className="pb-20">
      {hasBackdrop ? (
        <div className="relative">
          <div className="h-[48vh] min-h-[320px] w-full overflow-hidden">
            <img src={detail.backdrop ?? undefined} alt="" className="h-full w-full object-cover opacity-70" />
            <div className="absolute inset-0 scrim-b" />
          </div>
        </div>
      ) : null}

      {/* relative keeps the title block above the positioned backdrop/scrim */}
      <div className={`relative mx-auto max-w-6xl px-5 sm:px-8 ${hasBackdrop ? '-mt-36' : 'pt-10'}`}>
        <div className="flex flex-col gap-7 sm:flex-row sm:gap-9">
          {detail.poster ? (
            <img
              src={detail.poster}
              alt={detail.title}
              className="w-[172px] shrink-0 self-start rounded-print object-cover ring-1 ring-paper/15 sm:h-[258px] sm:w-[172px]"
            />
          ) : null}

          <div className="max-w-2xl space-y-5 pt-1">
            <div className="space-y-2">
              <h1 className="font-display text-[clamp(2.2rem,4.4vw,3.4rem)] leading-[0.95] text-paper">{detail.title}</h1>
              <p className="text-[13px] text-mist-400">
                {detail.type === 'tv' ? 'Series' : detail.type === 'archive' ? 'Public domain' : 'Film'}
                {detail.year ? (
                  <>
                    <span className="mx-1.5 text-mist-600/50">/</span>
                    <span className="tabular-nums">{detail.year}</span>
                  </>
                ) : null}
                {detail.runtime ? (
                  <>
                    <span className="mx-1.5 text-mist-600/50">/</span>
                    <span className="tabular-nums">{detail.runtime} min</span>
                  </>
                ) : null}
                {detail.rating ? (
                  <>
                    <span className="mx-1.5 text-mist-600/50">/</span>
                    <span className="tabular-nums text-lamp-300">{detail.rating.toFixed(1)}</span>
                  </>
                ) : null}
              </p>
            </div>

            {detail.tagline ? (
              <p className="font-display text-[22px] leading-snug text-lamp-300/90">{detail.tagline}</p>
            ) : null}
            <p className="text-[15px] leading-7 text-paper/70">{detail.overview}</p>

            <div className="flex flex-wrap gap-2">
              {detail.genres.map((genre) => (
                <span key={genre} className="rounded-full border border-paper/15 px-3 py-1 text-xs text-mist-400">
                  {genre}
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to={playHref} className="btn-primary">
                <Icon name="play" className="h-4 w-4" />
                {detail.type === 'tv' && playSeason !== null ? `Play S${playSeason} E1` : 'Play'}
              </Link>
              <button
                type="button"
                onClick={handleToggle}
                aria-pressed={saved}
                className={`btn-ghost ${saved ? 'border-lamp-500/60 text-lamp-300 hover:border-lamp-500' : ''}`}
              >
                <Icon name={saved ? 'check' : 'plus'} className="h-4 w-4" />
                {saved ? 'In my list' : 'Add to list'}
              </button>
            </div>
          </div>
        </div>

        {detail.type === 'tv' && detail.seasons.length ? (
          <section className="mt-14 space-y-5">
            <div className="flex items-baseline gap-4">
              <h2 className="font-display text-[26px] leading-none text-paper">Episodes</h2>
              <span className="rail-rule" aria-hidden="true" />
            </div>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
              {detail.seasons.map((item) => (
                <button
                  key={item.number}
                  type="button"
                  onClick={() => setSeason(item.number)}
                  aria-pressed={season === item.number}
                  className={`shrink-0 px-3.5 py-2 text-[13px] tabular-nums transition-colors ${
                    season === item.number
                      ? 'bg-paper font-medium text-ink-950'
                      : 'text-mist-400 hover:text-paper'
                  } rounded-full`}
                >
                  {item.number === 0 ? 'Specials' : `Season ${item.number}`}
                  <span className={season === item.number ? 'ml-1.5 text-ink-950/50' : 'ml-1.5 text-mist-600'}>
                    {item.episodes}
                  </span>
                </button>
              ))}
            </div>

            {guideError ? (
              <p className="text-sm text-danger">{guideError}</p>
            ) : !guide ? (
              <Spinner label="Loading episodes" />
            ) : (
              <div className="grid gap-x-10 lg:grid-cols-2">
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
          <section className="mt-14 space-y-5">
            <div className="flex items-baseline gap-4">
              <h2 className="font-display text-[26px] leading-none text-paper">Cast</h2>
              <span className="rail-rule" aria-hidden="true" />
            </div>
            <div className="no-scrollbar flex gap-5 overflow-x-auto pb-2">
              {detail.cast.map((member) => (
                <Link key={member.id} to={href(`/actor/${member.id}`)} className="group w-[104px] shrink-0 space-y-2.5">
                  <div className="aspect-square overflow-hidden rounded-full bg-ink-800 ring-1 ring-paper/10 transition-colors group-hover:ring-lamp-500/60">
                    {member.photo ? (
                      <img src={member.photo} alt={member.name} className="h-full w-full object-cover" />
                    ) : null}
                  </div>
                  <div>
                    <p className="truncate text-xs font-medium text-paper/85 group-hover:text-paper">{member.name}</p>
                    {member.role ? <p className="truncate text-[11px] text-mist-600">{member.role}</p> : null}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {detail.similar.length ? (
          <section className="mt-14 space-y-5">
            <div className="flex items-baseline gap-4">
              <h2 className="font-display text-[26px] leading-none text-paper">More like this</h2>
              <span className="rail-rule" aria-hidden="true" />
            </div>
            <div className="no-scrollbar flex gap-3.5 overflow-x-auto pb-2">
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
