import { createApp } from './app.mjs';

const PORT = Number(process.env.PORT || 8787);
const app = createApp();

app.listen(PORT, () => {
  console.log(`[bff] listening on http://127.0.0.1:${PORT} (tmdb ${process.env.TMDB_API_KEY ? 'configured' : 'MISSING'})`);
});
