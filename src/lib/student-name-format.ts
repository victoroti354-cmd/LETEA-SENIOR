export function capitalizeNameWords(value: string, trim = true) {
  const source = trim ? value.trim() : value;
  return source.toLowerCase().replace(/(^|[\s.'’-])(\p{L})/gu, (_match, separator: string, letter: string) =>
    `${separator}${letter.toUpperCase()}`);
}
