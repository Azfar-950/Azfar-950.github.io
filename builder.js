// Builds the shapes away from the page, so the animation never waits for them.
import * as S from './shapes.js';
onmessage = ({ data: { key, n } }) => {
  try { const s = S[key](n); postMessage({ key, s }, [s.pos.buffer, s.nrm.buffer]); }
  catch (e) { postMessage({ key, error: e.message }); }
};
