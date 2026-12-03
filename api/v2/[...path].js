// Vercel entry point. The same Express app that `npm run dev:api` serves locally
// is mounted here, so the API contract is identical in both places.
import { createApp } from '../../server/app.mjs';

const app = createApp();

export default app;
