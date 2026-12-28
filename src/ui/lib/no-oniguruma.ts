/** Stands in for `shiki/wasm` (see `vite.config.ts`), so builds leave out the 622 KB Oniguruma engine. */
export default function noOniguruma(): never {
  throw new Error('The build leaves out the Oniguruma engine. Use the "shiki-js" highlighter.');
}
