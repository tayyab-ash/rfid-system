import { restoreFiles, shortenFiles } from './design-files';

it('hides embedded files while editing and puts them back unchanged', () => {
  const a = 'data:image/webp;base64,AAAA+/==';
  const b = 'data:font/woff2;base64,BBBB';
  const html = `<style>@font-face{src:url(${b})}</style><img src="${a}"><img src="${a}">`;
  const short = shortenFiles(html);
  expect(short.html).toBe(
    '<style>@font-face{src:url(saved-file-1)}</style><img src="saved-file-2"><img src="saved-file-2">',
  );
  expect(restoreFiles(short.html, short.files)).toBe(html);
  // A name nobody knows is left for the API to complain about
  expect(restoreFiles('saved-file-9', short.files)).toBe('saved-file-9');
});
