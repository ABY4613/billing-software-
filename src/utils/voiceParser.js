import { SPOKEN_NUMBER_WORDS } from '../constants/defaults.js';
import { normalizeVehicleReg } from './formatters.js';

/**
 * Convert spoken number words into a numeric string if digits are absent.
 */
export function extractNumberFromSpeech(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;

  const numericMatches = raw.replace(/,/g, '').match(/\d+(?:\.\d+)?/g);
  if (numericMatches && numericMatches.length > 0) {
    return numericMatches[numericMatches.length - 1];
  }

  const tokens = raw
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let total = 0;
  let current = 0;
  let foundWord = false;

  for (const token of tokens) {
    const val = SPOKEN_NUMBER_WORDS[token];
    if (val === undefined) continue;
    foundWord = true;
    if (val === 100) {
      current = (current || 1) * 100;
    } else if (val === 1000) {
      total += (current || 1) * 1000;
      current = 0;
    } else {
      current += val;
    }
  }

  if (!foundWord) return null;
  return String(total + current);
}

/**
 * Parse spoken item & price commands such as:
 * - "Engine Oil 450" -> { item: "Engine Oil", qty: 1, price: "450" }
 * - "2 Spark Plug 130" -> { item: "Spark Plug", qty: 2, price: "130" }
 * - "Brake Shoe rupees 220" -> { item: "Brake Shoe", qty: 1, price: "220" }
 */
export function parseSpokenItemAndPrice(speech) {
  const raw = String(speech || '').trim();
  const cleaned = raw
    .replace(/(₹|rs\.?|rupees?|inr|രൂപ)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return { item: 'Service Work', qty: 1, price: '' };
  }

  // Match optional leading quantity + item + trailing price: e.g. "2 Spark Plug 130"
  const qtyItemPriceMatch = cleaned.match(/^(\d+)\s+(.+?)\s+(\d+(?:\.\d+)?)$/);
  if (qtyItemPriceMatch) {
    const qtyVal = Math.max(1, parseInt(qtyItemPriceMatch[1], 10));
    const itemName = cleanItemLabel(qtyItemPriceMatch[2]);
    return {
      item: itemName || 'Service Work',
      qty: qtyVal,
      price: qtyItemPriceMatch[3],
    };
  }

  // Standard pattern: "Engine Oil 450"
  const itemPriceMatch = cleaned.match(/^(.*?)\s+(\d+(?:\.\d+)?)$/);
  if (itemPriceMatch) {
    const itemName = cleanItemLabel(itemPriceMatch[1]);
    return {
      item: itemName || 'Service Work',
      qty: 1,
      price: itemPriceMatch[2],
    };
  }

  // Fallback: check if trailing words represent a number ("Engine oil four hundred")
  const tokens = cleaned.split(' ');
  for (let i = Math.max(1, tokens.length - 3); i < tokens.length; i++) {
    const tail = tokens.slice(i).join(' ');
    const parsedTail = extractNumberFromSpeech(tail);
    if (parsedTail !== null) {
      const head = cleanItemLabel(tokens.slice(0, i).join(' '));
      if (head) {
        return {
          item: head,
          qty: 1,
          price: parsedTail,
        };
      }
    }
  }

  return {
    item: cleanItemLabel(cleaned),
    qty: 1,
    price: '',
  };
}

function cleanItemLabel(text) {
  const trimmed = String(text || '')
    .replace(/\b(price|rate|for|at|cost|amount)\s*$/i, '')
    .trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Format dictated value according to target field type.
 */
export function formatDictatedFieldValue(transcript, fieldType) {
  const raw = String(transcript || '').trim();
  if (!raw) return '';

  if (fieldType === 'vehno') {
    return normalizeVehicleReg(raw);
  }

  if (fieldType === 'phone') {
    // Convert spoken single digit words if browser outputs words
    const wordMap = {
      zero: '0',
      oh: '0',
      one: '1',
      two: '2',
      three: '3',
      four: '4',
      five: '5',
      six: '6',
      seven: '7',
      eight: '8',
      nine: '9',
    };
    const converted = raw
      .toLowerCase()
      .split(/\s+/)
      .map((t) => (wordMap[t] !== undefined ? wordMap[t] : t))
      .join('');
    const digits = converted.replace(/[^0-9+]/g, '');
    return digits || raw;
  }

  if (fieldType === 'number') {
    const num = extractNumberFromSpeech(raw);
    return num !== null ? num : '';
  }

  return raw.charAt(0).toUpperCase() + raw.slice(1);
}
