// Italian interface text, keyed by the English it replaces. Loaded only when
// Italian is chosen (see i18n.js). One part per area of the tool.
import page from './it-page.js';
import calc from './it-calc.js';
import lab from './it-lab.js';
import checks from './it-checks.js';
import ref from './it-ref.js';
import devices from './it-devices.js';

export default new Map(Object.entries({ ...page, ...calc, ...lab, ...checks, ...ref, ...devices }));
