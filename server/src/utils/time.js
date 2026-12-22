// Times are saved as "YYYY-MM-DD HH:MM:SS" in UTC (docs/data-model.md). In that
// format, comparing two texts with < and > is the same as comparing two moments.
const toText = (date) => date.toISOString().slice(0, 19).replace('T', ' ');
const toDate = (text) => new Date(`${text.replace(' ', 'T')}Z`);

export const utcNow = () => toText(new Date());
export const addSeconds = (text, seconds) => toText(new Date(toDate(text).getTime() + seconds * 1000));
export const addDays = (text, days) => addSeconds(text, days * 86_400);
export const secondsBetween = (from, to) => Math.round((toDate(to) - toDate(from)) / 1000);
