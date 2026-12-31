import type { PublishedTranslation } from './publishedTranslation';

export function searchPublished(list: PublishedTranslation[], search: string): PublishedTranslation[] {
  const wanted = search.trim().toLowerCase();
  return list.filter(({ details }) =>
    [details.language, details.displayName, details.translator, details.credit ?? '', details.code].some((value) =>
      value.toLowerCase().includes(wanted),
    ),
  );
}
