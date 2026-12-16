import { DOCTRINES, BONUS_LABELS, doctrineById } from '../data/doctrines.js';

/**
 * Sum the bonuses of a doctrine. Research is an array (one entry per tier) of the
 * chosen option id, or null. Tiers after the first unresearched one do not count.
 */
export function doctrineTotals(state, doctrineId = state.active) {
  const doc = doctrineById(doctrineId);
  const research = state.research?.[doc.id] ?? [];
  const bonus = {};
  let researched = 0;
  for (let i = 0; i < doc.tiers.length; i++) {
    const opt = doc.tiers[i].options.find((o) => o.id === research[i]);
    if (!opt) break;
    researched++;
    for (const [k, v] of Object.entries(opt.bonus)) bonus[k] = (bonus[k] ?? 0) + v;
  }
  return { doctrine: doc, bonus, researched, total: doc.tiers.length };
}

/** Bonuses as a list of {key,label,value,text,good} in a stable order. */
export function bonusList(bonus) {
  return Object.keys(BONUS_LABELS)
    .filter((k) => bonus[k])
    .map((k) => {
      const meta = BONUS_LABELS[k];
      const v = bonus[k];
      const text = `${v > 0 ? '+' : ''}${v}${meta.pct ? '%' : ''}`;
      const good = meta.lowerIsBetter ? v < 0 : v > 0;
      return { key: k, label: meta.label, value: v, text, good };
    });
}

export function bonusSummary(bonus) {
  // Order: the order the bonuses were first granted reads most naturally.
  const order = [];
  for (const k of Object.keys(bonus)) if (bonus[k] && !order.includes(k)) order.push(k);
  return order.map((k) => {
    const meta = BONUS_LABELS[k];
    const v = bonus[k];
    return `${meta.label} ${v > 0 ? '+' : ''}${v}${meta.pct ? '%' : ''}`;
  }).join(' · ');
}

/** Toggle research of an option; researching replaces the tier's other option. */
export function setResearch(state, doctrineId, tierIndex, optionId) {
  const doc = doctrineById(doctrineId);
  const research = [...(state.research?.[doc.id] ?? Array(doc.tiers.length).fill(null))];
  research[tierIndex] = research[tierIndex] === optionId ? null : optionId;
  return { ...state, research: { ...state.research, [doc.id]: research } };
}

export { DOCTRINES };
