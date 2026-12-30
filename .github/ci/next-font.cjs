// Next build smoke test only: no font service or deployable styling artifact.
// Use real font bytes from the locked Next dependency rather than a remote URL.
const font = require.resolve('next/dist/compiled/@vercel/og/noto-sans-v27-latin-regular.ttf');
module.exports = {
  'https://fonts.googleapis.com/css2?family=Roboto:wght@100;300;400;500&display=swap':
    `/* latin */
@font-face {
  font-family: 'Roboto';
  font-style: normal;
  font-weight: 100 500;
  src: url(${font}) format('truetype');
}`,
};
