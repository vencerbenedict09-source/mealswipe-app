export const isoDate = (date = new Date()) => date.toISOString().slice(0, 10);

export const startOfWeek = (date = new Date()) => {
  const d = new Date(date);
  const day = d.getDay();
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return d;
};
