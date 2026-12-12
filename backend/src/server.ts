import { buildApp } from './app';

const port = Number(process.env.PORT ?? 4000);

buildApp().listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
