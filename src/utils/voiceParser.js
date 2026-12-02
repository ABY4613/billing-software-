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

function cleanItemLabel(text) {
  const trimmed = String(text || '')
    .replace(/^(add|insert|put|new)\s+/i, '')
    .replace(/\b(price|rate|for|at|cost|amount|to|rs|rupees?)\s*$/i, '')
    .trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Parse spoken item & price commands such as:
 * - "Add engine oil 450" -> { item: "Engine oil", qty: 1, price: "450" }
 * - "Engine Oil 450" -> { item: "Engine Oil", qty: 1, price: "450" }
 * - "Add 2 spark plug 130" -> { item: "Spark plug", qty: 2, price: "130" }
 */
export function parseSpokenItemAndPrice(speech) {
  const raw = String(speech || '').trim();
  const cleaned = raw
    .replace(/(₹|rs\.?|rupees?|inr|രൂപ)/gi, ' ')
    .replace(/^(add|insert|put)\s+/i, '')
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

  // Fallback: trailing spoken number words ("Engine oil four hundred")
  const tokens = cleaned.split(' ');
  for (let i = Math.max(1, tokens.length - 3); i < tokens.length; i += 1) {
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

/**
 * Parse a full natural voice command for the workshop billing table.
 * Returns a structured command object:
 * - { type: 'CLEAR_DISCOUNT' }
 * - { type: 'SET_DISCOUNT', amount }
 * - { type: 'SHOW_TOTAL' }
 * - { type: 'SAVE_BILL' }
 * - { type: 'NEW_BILL' }
 * - { type: 'CLEAR_BILL' }
 * - { type: 'REMOVE_ITEM', targetItem }
 * - { type: 'UPDATE_QTY', targetItem, qty }
 * - { type: 'UPDATE_PRICE', targetItem, price }
 * - { type: 'ADD_ITEM', item, qty, price }
 */
export function parseVoiceCommand(transcript) {
  const raw = String(transcript || '').trim();
  const normalized = raw
    .replace(/(₹|rs\.?|rupees?|inr|രൂപ)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const lower = normalized.toLowerCase();

  if (!normalized) {
    return { type: 'UNKNOWN', raw };
  }

  // 1. Bill-level commands
  if (/^(clear|remove|delete|reset)\s+discount$/i.test(lower)) {
    return { type: 'CLEAR_DISCOUNT', raw };
  }

  const discountMatch = lower.match(/^(?:add|set|apply|give)?\s*discount(?:\s+to|\s+of)?\s+(.+)$/i);
  if (discountMatch) {
    const amt = extractNumberFromSpeech(discountMatch[1]);
    if (amt !== null) {
      return { type: 'SET_DISCOUNT', amount: amt, raw };
    }
  }

  if (/^(show|read|check|what(?:'s| is)?(?: the)?)\s*(?:grand\s*)?total$/i.test(lower)) {
    return { type: 'SHOW_TOTAL', raw };
  }

  if (/^(save\s+(?:the\s+)?(?:bill|invoice)|സേവ്\s*ബിൽ)$/i.test(lower)) {
    return { type: 'SAVE_BILL', raw };
  }

  if (/^(new\s+(?:bill|invoice)|start\s+new\s+bill|പുതിയ\s*ബിൽ)$/i.test(lower)) {
    return { type: 'NEW_BILL', raw };
  }

  if (/^(clear|delete|reset)\s+(?:the\s+)?(?:bill|invoice|all)$/i.test(lower)) {
    return { type: 'CLEAR_BILL', raw };
  }

  // 2. REMOVE item commands: "Remove engine oil", "Delete clutch roller"
  const removeMatch = normalized.match(/^(?:remove|delete)\s+(.+)$/i);
  if (removeMatch) {
    return {
      type: 'REMOVE_ITEM',
      targetItem: removeMatch[1].trim(),
      raw,
    };
  }

  // 3. EDIT quantity commands:
  //    "Change quantity to 2", "Change engine oil quantity to 2", "Update spark plug qty to 3"
  const qtyWithItemMatch = normalized.match(
    /^(?:change|update|set)\s+(.+?)\s+(?:quantity|qty)\s+(?:to\s+)?(.+)$/i
  );
  if (qtyWithItemMatch) {
    const qtyVal = extractNumberFromSpeech(qtyWithItemMatch[2]);
    if (qtyVal !== null && Number(qtyVal) > 0) {
      return {
        type: 'UPDATE_QTY',
        targetItem: qtyWithItemMatch[1].trim(),
        qty: Number(qtyVal),
        raw,
      };
    }
  }

  const qtyOnlyMatch = normalized.match(
    /^(?:change|update|set)\s+(?:the\s+)?(?:quantity|qty)\s+(?:to\s+)?(.+)$/i
  );
  if (qtyOnlyMatch) {
    const qtyVal = extractNumberFromSpeech(qtyOnlyMatch[1]);
    if (qtyVal !== null && Number(qtyVal) > 0) {
      return {
        type: 'UPDATE_QTY',
        targetItem: null,
        qty: Number(qtyVal),
        raw,
      };
    }
  }

  // 4. EDIT price commands:
  //    "Change engine oil price to 500", "Update clutch roller to 300"
  const editPriceMatch = normalized.match(
    /^(?:change|update|set)\s+(.+?)(?:\s+(?:price|rate))?\s+(?:to|at)\s+(.+)$/i
  );
  if (editPriceMatch) {
    const newPrice = extractNumberFromSpeech(editPriceMatch[2]);
    if (newPrice !== null) {
      return {
        type: 'UPDATE_PRICE',
        targetItem: editPriceMatch[1].replace(/\b(price|rate)\s*$/i, '').trim(),
        price: newPrice,
        raw,
      };
    }
  }

  // 5. ADD item command: "Add engine oil 450", "Engine Oil 450", "Add 2 spark plug 130"
  const parsedAdd = parseSpokenItemAndPrice(normalized);
  return {
    type: 'ADD_ITEM',
    item: parsedAdd.item,
    qty: parsedAdd.qty,
    price: parsedAdd.price,
    raw,
  };
}

/**
 * Find matching row indices in the billing table by fuzzy substring match.
 */
export function findMatchingBillRows(items, targetQuery) {
  const q = String(targetQuery || '').toLowerCase().trim();
  if (!q) return [];
  const qTokens = q.split(/\s+/).filter(Boolean);

  const exactMatches = [];
  const partialMatches = [];

  items.forEach((row, index) => {
    const desc = String(row.desc || '').toLowerCase().trim();
    if (!desc) return;
    if (desc === q) {
      exactMatches.push({ row, index });
    } else if (desc.includes(q) || q.includes(desc) || qTokens.every((t) => desc.includes(t))) {
      partialMatches.push({ row, index });
    }
  });

  return exactMatches.length > 0 ? exactMatches : partialMatches;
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
