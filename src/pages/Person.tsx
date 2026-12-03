import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { PersonDetail } from '../api/types';
import MediaCard from '../components/MediaCard';
import Spinner from '../components/Spinner';

export default function Person() {
  const { id } = useParams();
  const [person, setPerson] = useState<PersonDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setPerson(null);
    setError(null);
    api
      .person(id, controller.signal)
      .then(setPerson)
      .catch((err) => {
        if (err.name !== 'AbortError') setError(err.message);
      });
    return () => controller.abort();
  }, [id]);

  if (error) return <p className="px-5 py-10 text-sm text-hype-400 sm:px-8">{error}</p>;
  if (!person) return <Spinner label="Loading person" />;

  const facts = [
    ['Known for', person.department],
    ['Born', person.birthday],
    ['Died', person.deathday],
    ['From', person.placeOfBirth]
  ].filter(([, value]) => Boolean(value)) as [string, string][];

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-5 py-8 sm:px-8">
      <div className="flex flex-col gap-6 sm:flex-row">
        <div className="h-[240px] w-[180px] shrink-0 overflow-hidden rounded-2xl bg-ink-800 ring-1 ring-white/10">
          {person.photo ? <img src={person.photo} alt={person.name} className="h-full w-full object-cover" /> : null}
        </div>
        <div className="space-y-3">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{person.name}</h1>
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-white/50">
            {facts.map(([label, value]) => (
              <div key={label} className="flex gap-2">
                <dt className="uppercase tracking-widest text-white/30">{label}</dt>
                <dd className="text-white/70">{value}</dd>
              </div>
            ))}
          </dl>
          {person.biography ? (
            <p className="max-w-3xl whitespace-pre-line text-sm leading-relaxed text-white/60 line-clamp-[12]">
              {person.biography}
            </p>
          ) : (
            <p className="text-sm text-white/40">No biography on record.</p>
          )}
        </div>
      </div>

      {person.knownFor.length ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight">Known for</h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
            {person.knownFor.map((item) => (
              <MediaCard key={`${item.type}-${item.id}`} item={item} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
