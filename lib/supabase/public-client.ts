// Catalogue reads run on the server and never need a browser auth client,
// session persistence, refresh timers, or URL session detection.
export { publicSupabase } from "./public";
