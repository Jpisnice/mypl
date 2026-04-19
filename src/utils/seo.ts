export function seo(opts: { title: string; description?: string }) {
  return [
    { title: opts.title },
    ...(opts.description
      ? [{ name: "description", content: opts.description } as const]
      : []),
  ];
}
