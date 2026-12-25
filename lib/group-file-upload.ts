// Parse locally so a private roster never becomes a public attachment.
export function parseRoster(value:string,quantity:number){
  const rows=value.replace(/(?:\r?\n)+$/, "").split(/\r?\n/);
  if(rows.length!==quantity || rows.some(row=>row.includes("\t") || !row.trim() || row.trim().length>120)) return null;
  return rows.map(row=>row.trim());
}
