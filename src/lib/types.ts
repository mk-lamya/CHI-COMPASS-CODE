export type Topic = { id: string; label: string; emoji: string };
export type ContentType = { id: number; name: string; color: string };
export type Room = { id: number; n: string; cap: number | null; f: string };
/** Compact session: n=name, ty=typeId, r=roomId, st/en=epoch ms, c=contentIds, tp=topics, k=slot kind */
/** x: changes announced in the feed (cancelled + why, moved from another room, rescheduled n times) */
export type Session = { id: number; n: string; ty: number; r: number | null; st: number; en: number; c: number[]; tp: string[]; k: string; x?: { cancelled?: true; why?: string; movedFrom?: number; rescheduled?: number } };
/** Compact content: t=title, a="Name|Institution"[], ab=abstract, sum=first sentence */
export type Content = { id: number; t: string; ty: number; s: number[]; a: string[]; ab: string; sum: string; doi: string | null; tp: string[] };

export type ProgrammeMeta = {
  edition: string;
  name: string;
  location: string;
  tz: string;
  start: number | null;
  end: number | null;
  a11yFaq: string | null;
  licence: string;
  builtAt: string;
};

export type Programme = {
  meta: ProgrammeMeta;
  topics: Topic[];
  types: ContentType[];
  rooms: Room[];
  sessions: Session[];
  contents: Content[];
};
