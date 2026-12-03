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

  if (error) return <p className="px-5 py-10 text-sm text-danger sm:px-8">{error}</p>;
  if (!person) return <Spinner label="Loading person" />;

  const facts = [
    ['Known for', person.department],
    ['Born', person.birthday],
    ['Died', person.deathday],
    ['From', person.placeOfBirth]
  ].filter(([, value]) => Boolean(value)) as [string, string][];

  return (
    <div className="mx-auto max-w-6xl space-y-14 px-5 py-10 sm:px-8">
      <div className="flex flex-col gap-8 sm:flex-row sm:gap-10">
        <div className="print h-[260px] w-[196px] shrink-0 self-start">
          {person.photo ? <img src={person.photo} alt={person.name} className="h-full w-full object-cover" /> : null}
        </div>
        <div className="max-w-2xl space-y-5">
          <h1 className="font-display text-[clamp(2.4rem,4.6vw,3.6rem)] leading-[0.95] text-paper">{person.name}</h1>
          <dl className="flex flex-wrap gap-x-8 gap-y-2 text-[13px]">
            {facts.map(([label, value]) => (
              <div key={label} className="flex gap-2">
                <dt className="text-mist-600">{label}</dt>
                <dd className="text-paper/80">{value}</dd>
              </div>
            ))}
          </dl>
          {person.biography ? (
            <p className="max-w-[65ch] text-[15px] leading-7 text-paper/70 line-clamp-[12]">{person.biography}</p>
          ) : (
            <p className="text-sm text-mist-500">No biography on record.</p>
          )}
        </div>
      </div>

      {person.knownFor.length ? (
        <section className="space-y-5">
          <div className="flex items-baseline gap-4">
            <h2 className="font-display text-[26px] leading-none text-paper">Known for</h2>
            <span className="rail-rule" aria-hidden="true" />
          </div>
          <div className="grid grid-cols-3 gap-x-3.5 gap-y-6 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
            {person.knownFor.map((item) => (
              <MediaCard key={`${item.type}-${item.id}`} item={item} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
