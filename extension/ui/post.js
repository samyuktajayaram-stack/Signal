// The simulated feed rewrites a post's words to mark them; on a real site Signal never rewrites the page
// (it uses the browser's highlight layer instead, see detail.js), so this only escapes text.
import { esc } from './pods.js';
export const textHTML = t => esc(t);
