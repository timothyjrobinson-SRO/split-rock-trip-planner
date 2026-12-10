import type { AccessOption, River } from '../data/rivers';

/**
 * The one-line description for a put-in or take-out, always in this order:
 * access difficulty · shuttle · parking · flat water only. Facts set in the data win; otherwise
 * they're worked out from the notes and the route, or shown as not yet known.
 */
export function accessLine(o: AccessOption, river: River, _kind: 'put-in' | 'take-out', other?: AccessOption) {
  const note = (o.note || '').toLowerCase();
  const access = o.access
    || (/portage|1\.\d km|long carry|steep|cliff/.test(note) ? 'Difficult'
      : /stairs|carry|tight|bumpy|ruts|rough|walk/.test(note) ? 'Moderate'
        : /launch|dock|boat ramp|beach/.test(`${note} ${o.name.toLowerCase()}`) ? 'Easy' : '');
  const loop = !!other && other.id === o.id;
  const shuttle = o.shuttle || (loop ? 'none' : other ? 'required' : '');
  const parking = o.parking ? (o.parking.paid ? 'Paid parking' : 'Free parking') : 'Parking not yet known';
  const flat = o.flatOnly ?? !(river.paddling || ['whitewater']).includes('whitewater');
  return [
    access ? `${access} access` : 'Access not yet rated',
    shuttle === 'required' ? 'Shuttle required' : shuttle === 'recommended' ? 'Shuttle recommended' : shuttle === 'none' ? 'No shuttle (same put-in and take-out)' : 'Shuttle: check',
    parking,
    flat ? 'Flat water only' : '',
  ].filter(Boolean).join(' · ');
}
