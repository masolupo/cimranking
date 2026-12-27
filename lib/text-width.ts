/** Larghezza stimata di un testo in grassetto, in em (serve per farlo stare in una riga). */
export function textWidth(text: string) {
  return [...text].reduce((sum, ch) => {
    if (/\p{Extended_Pictographic}/u.test(ch)) return sum + 1.4;
    if (/[mwMW]/.test(ch)) return sum + 0.95;
    if (/[\s.,:;'!|ijlI]/.test(ch)) return sum + 0.36;
    if (/\p{Lu}/u.test(ch)) return sum + 0.76;
    return sum + 0.63;
  }, 0);
}
