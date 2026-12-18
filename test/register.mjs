// Pokretanje testova u Nodeu: rješavanje uvoza bez
// ekstenzije (.ts) i JSON uvoza – kako ih rješava Metro u aplikaciji.
import { register } from 'node:module';

register('./loader.mjs', import.meta.url);
