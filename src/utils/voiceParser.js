import { DEFAULT_SERVICES, SPOKEN_NUMBER_WORDS } from '../constants/defaults.js';
import { normalizeVehicleReg } from './formatters.js';

/**
 * Convert spoken number phrases (English, Malayalam, Hindi) into a numeric string.
 * Handles:
 * - digits ("450", "1,250")
 * - compound spoken hundreds ("four fifty" -> "450", "two twenty" -> "220")
 * - standard spoken numbers ("four hundred fifty" -> "450", "ഇരുനൂറ്" -> "200")
 */
export function extractNumberFromSpeech(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;

  // Normalize Malayalam/Devanagari digits if any
  const asciiDigits = raw
    .replace(/[൦-൯]/g, (d) => String(d.charCodeAt(0) - 0x0d66))
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));

  const numericMatches = asciiDigits.replace(/,/g, '').match(/\d+(?:\.\d+)?/g);
  if (numericMatches && numericMatches.length > 0) {
    return numericMatches[numericMatches.length - 1];
  }

  const tokens = asciiDigits
    .toLowerCase()
    .replace(/[,?.!₹]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const wordValues = [];
  for (const token of tokens) {
    const val = SPOKEN_NUMBER_WORDS[token];
    if (val !== undefined) {
      wordValues.push(val);
    }
  }

  if (wordValues.length === 0) return null;

  // Handle Indian colloquial hundreds like "four fifty" (4, 50 -> 450) or "two thirty five" (2, 30, 5 -> 235)
  if (
    wordValues.length >= 2 &&
    wordValues[0] >= 1 &&
    wordValues[0] <= 9 &&
    wordValues[1] >= 10 &&
    wordValues[1] < 100
  ) {
    const tailSum = wordValues.slice(1).reduce((acc, v) => acc + v, 0);
    if (tailSum < 100) {
      return String(wordValues[0] * 100 + tailSum);
    }
  }

  let total = 0;
  let current = 0;

  for (const val of wordValues) {
    if (val === 100) {
      current = (current || 1) * 100;
    } else if (val >= 200 && val < 1000 && val % 100 === 0) {
      current += val;
    } else if (val === 1000) {
      total += (current || 1) * 1000;
      current = 0;
    } else {
      current += val;
    }
  }

  return String(total + current);
}

/**
 * Replace spoken number words inside a mixed phrase with digits so item/price/qty regexes work uniformly.
 * e.g. "Engine oil four fifty" -> "Engine oil 450", "Brake shoe ഇരുനൂറ്" -> "Brake shoe 200"
 */
function replaceSpokenNumberSequences(phrase) {
  const tokens = String(phrase || '').trim().split(/\s+/).filter(Boolean);
  const out = [];
  let run = [];

  const flushRun = () => {
    if (run.length === 0) return;
    const numStr = extractNumberFromSpeech(run.join(' '));
    if (numStr !== null) out.push(numStr);
    else out.push(...run);
    run = [];
  };

  for (const tok of tokens) {
    const cleanTok = tok.toLowerCase().replace(/[,?.!₹]/g, '');
    if (SPOKEN_NUMBER_WORDS[cleanTok] !== undefined) {
      run.push(cleanTok);
    } else {
      flushRun();
      out.push(tok);
    }
  }
  flushRun();
  return out.join(' ');
}

/**
 * Convert digit-by-digit spoken words ("nine four four seven", "double zero") into digits
 * without summing consecutive single-digit words.
 */
function replaceDigitSequenceWords(text) {
  const normalized = String(text || '')
    .replace(/[൦-൯]/g, (d) => String(d.charCodeAt(0) - 0x0d66))
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
  const tokens = normalized.trim().split(/\s+/).filter(Boolean);
  const out = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const cleanTok = tokens[i].toLowerCase().replace(/[,?.!₹-]/g, '');
    if ((cleanTok === 'double' || cleanTok === 'triple') && i + 1 < tokens.length) {
      const nextTok = tokens[i + 1].toLowerCase().replace(/[,?.!₹-]/g, '');
      const repeat = cleanTok === 'double' ? 2 : 3;
      const nextVal = /^\d$/.test(nextTok) ? nextTok : SPOKEN_NUMBER_WORDS[nextTok];
      if (nextVal !== undefined && Number(nextVal) >= 0 && Number(nextVal) <= 9) {
        out.push(String(nextVal).repeat(repeat));
        i += 1;
        continue;
      }
    }

    const mapped = SPOKEN_NUMBER_WORDS[cleanTok];
    if (mapped !== undefined) {
      out.push(String(mapped));
    } else {
      out.push(tokens[i]);
    }
  }

  return out.join(' ');
}

/**
 * Normalize a 10-digit Indian mobile number from speech ("9 4 4 7 0 0 0 0 0 0" -> "9447000000").
 */
export function extractMobile10Digits(raw) {
  const withDigits = replaceDigitSequenceWords(String(raw || ''));
  const digitsOnly = withDigits.replace(/\D/g, '');
  if (!digitsOnly) return '';
  if (digitsOnly.length === 12 && digitsOnly.startsWith('91')) {
    return digitsOnly.slice(2);
  }
  if (digitsOnly.length === 11 && digitsOnly.startsWith('0')) {
    return digitsOnly.slice(1);
  }
  if (digitsOnly.length > 10) {
    return digitsOnly.slice(-10);
  }
  return digitsOnly;
}

function tokenizeForMatch(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !['work', 'set', 'element', 'and', 'or', 'for', 'the', 'a'].includes(w));
}

/**
 * Fuzzy-match a spoken item name against the quick-add services catalog.
 * Returns the best matching service object or null.
 */
export function fuzzyMatchQuickService(queryText, services = DEFAULT_SERVICES) {
  const qRaw = String(queryText || '').toLowerCase().trim();
  if (!qRaw || !Array.isArray(services) || services.length === 0) return null;

  const qTokens = tokenizeForMatch(qRaw);
  if (qTokens.length === 0) return null;

  let bestService = null;
  let bestScore = 0;

  for (const svc of services) {
    const svcName = String(svc.name || '').toLowerCase();
    // Split slash alternatives like "Brake Shoe / Brake Pad"
    const variants = svcName.split('/').map((v) => v.trim());

    for (const variant of variants) {
      if (variant === qRaw || svcName === qRaw) {
        return svc;
      }

      const vTokens = tokenizeForMatch(variant);
      if (vTokens.length === 0) continue;

      let matched = 0;
      for (const qt of qTokens) {
        if (vTokens.some((vt) => vt === qt || vt.startsWith(qt) || qt.startsWith(vt))) {
          matched += 1;
        }
      }

      if (matched === 0) continue;

      const precision = matched / qTokens.length;
      const recall = matched / vTokens.length;
      const score = (precision * 0.55) + (recall * 0.45);

      // Require strong token overlap (e.g. >= 0.55 and at least 1 meaningful match)
      if (score >= 0.55 && score > bestScore) {
        bestScore = score;
        bestService = svc;
      }
    }
  }

  return bestService;
}

function cleanItemLabel(text) {
  const trimmed = String(text || '')
    .replace(/^(add|insert|put|new|please)\s+/i, '')
    .replace(/\b(price|rate|for|at|cost|amount|to|rs|rupees?)\s*$/i, '')
    .trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Parse a single spoken item segment:
 * - "Add engine oil 450" -> { item: "Engine Oil Change (4T)" or "Engine oil", qty: 1, price: "450" }
 * - "Engine oil change 430 quantity 2" -> { item: "Engine Oil Change (4T)", qty: 2, price: "430" }
 * - "2 Spark plug 130" -> { item: "Spark Plug", qty: 2, price: "130" }
 * - "Engine oil" (no price) -> matches quick-add service & uses default rate (430)
 */
export function parseSpokenItemSegment(segment, services = DEFAULT_SERVICES) {
  const prepped = replaceSpokenNumberSequences(
    String(segment || '')
      .replace(/(₹|rs\.?|rupees?|inr|രൂപ|रुपये|रुपए)/gi, ' ')
      .replace(/^(add|insert|put|plus)\s+/i, '')
      .replace(/\s+/g, ' ')
      .trim()
  );

  if (!prepped) {
    return null;
  }

  let working = prepped;
  let qty = 1;

  // Extract explicit trailing/inline quantity: "quantity 2", "qty 2", "x 2", "2 nos", "2 pieces"
  const explicitQtyMatch = working.match(
    /\b(?:quantity|qty|nos|pieces|pcs)\s*(?:is|of|:)?\s*(\d+)\b/i
  );
  if (explicitQtyMatch) {
    qty = Math.max(1, parseInt(explicitQtyMatch[1], 10));
    working = working.replace(explicitQtyMatch[0], ' ').replace(/\s+/g, ' ').trim();
  } else {
    const qtyBeforeUnitMatch = working.match(/\b(\d+)\s*(?:quantity|qty|nos|pieces|pcs)\b/i);
    if (qtyBeforeUnitMatch) {
      qty = Math.max(1, parseInt(qtyBeforeUnitMatch[1], 10));
      working = working.replace(qtyBeforeUnitMatch[0], ' ').replace(/\s+/g, ' ').trim();
    } else {
      // Optional leading quantity: "2 Spark plug 130"
      const leadQtyMatch = working.match(/^(\d+)\s+(.+)$/);
      if (leadQtyMatch) {
        qty = Math.max(1, parseInt(leadQtyMatch[1], 10));
        working = leadQtyMatch[2].trim();
      }
    }
  }

  let rawItemText = working;
  let spokenPrice = '';

  const trailingPriceMatch = working.match(/^(.*?)\s+(\d+(?:\.\d+)?)$/);
  if (trailingPriceMatch) {
    rawItemText = trailingPriceMatch[1].trim();
    spokenPrice = trailingPriceMatch[2];
  }

  const label = cleanItemLabel(rawItemText);
  const matchedService = fuzzyMatchQuickService(label || rawItemText, services);

  if (matchedService) {
    return {
      item: matchedService.name,
      serviceId: matchedService.id,
      qty,
      price: spokenPrice !== '' ? spokenPrice : String(matchedService.rate),
    };
  }

  if (!label && !spokenPrice) return null;

  return {
    item: label || 'Service Work',
    serviceId: '',
    qty,
    price: spokenPrice,
  };
}

/**
 * Backward-compatible single item+price parser.
 */
export function parseSpokenItemAndPrice(speech, services = DEFAULT_SERVICES) {
  return (
    parseSpokenItemSegment(speech, services) || {
      item: 'Service Work',
      serviceId: '',
      qty: 1,
      price: '',
    }
  );
}

/**
 * Split multi-item spoken phrases like "Engine oil 430 and spark plug 130".
 * Avoids breaking single service names like "Fork Oil and Seal Work".
 */
function splitMultiItemTranscript(cleanedTranscript, services) {
  const parts = cleanedTranscript
    .split(/\s*(?:,|\band\b|\bthen\b|\bplus\b)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length <= 1) return [cleanedTranscript];

  // If the whole phrase already matches a single service name cleanly without multiple numbers, keep as 1 item
  const wholeNumbers = cleanedTranscript.match(/\d+(?:\.\d+)?/g) || [];
  if (wholeNumbers.length <= 1 && fuzzyMatchQuickService(cleanedTranscript, services)) {
    return [cleanedTranscript];
  }

  return parts;
}

/**
 * Parse a full voice command into an array of actions (supporting multiple items in one sentence).
 */
export function parseVoiceCommand(transcript, services = DEFAULT_SERVICES) {
  const raw = String(transcript || '').trim();
  const normalized = raw
    .replace(/(₹|rs\.?|rupees?|inr|രൂപ|रुपये|रुपए)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const lower = normalized.toLowerCase();

  if (!normalized) {
    return { type: 'UNKNOWN', raw };
  }

  // 1. Customer / Vehicle / Mobile field commands via main Voice Command button
  const custNameMatch = normalized.match(/^(?:customer\s+name|name\s+is|customer)\s+(.+)$/i);
  if (custNameMatch) {
    const val = custNameMatch[1].trim();
    return {
      type: 'SET_CUSTOMER_NAME',
      value: val.charAt(0).toUpperCase() + val.slice(1),
      raw,
    };
  }

  const vehNoMatch = normalized.match(
    /^(?:vehicle\s+(?:reg(?:istration)?\s*)?(?:number|no)|reg\s*(?:number|no)|bike\s+number|scooter\s+number)\s+(.+)$/i
  );
  if (vehNoMatch) {
    return {
      type: 'SET_VEHICLE_NO',
      value: normalizeVehicleReg(replaceDigitSequenceWords(vehNoMatch[1])),
      raw,
    };
  }

  const vehModelMatch = normalized.match(
    /^(?:bike\s+model|scooter\s+model|vehicle\s+model|model)\s+(.+)$/i
  );
  if (vehModelMatch) {
    const val = vehModelMatch[1].trim();
    return {
      type: 'SET_VEHICLE_MODEL',
      value: val.charAt(0).toUpperCase() + val.slice(1),
      raw,
    };
  }

  const mobileMatch = normalized.match(
    /^(?:customer\s+)?(?:mobile|phone|contact)(?:\s+number|\s+no)?\s+(.+)$/i
  );
  if (mobileMatch) {
    const digits = extractMobile10Digits(mobileMatch[1]);
    return {
      type: 'SET_MOBILE',
      value: digits,
      raw,
    };
  }

  // 2. Discount & Bill-level commands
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

  // 3. Remove item
  const removeMatch = normalized.match(/^(?:remove|delete)\s+(.+)$/i);
  if (removeMatch) {
    return {
      type: 'REMOVE_ITEM',
      targetItem: removeMatch[1].trim(),
      raw,
    };
  }

  // 4. Edit quantity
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

  // 5. Edit price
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

  // 6. Add one or multiple items ("Engine oil 430 and spark plug 130")
  const segments = splitMultiItemTranscript(normalized, services);
  const parsedItems = segments
    .map((seg) => parseSpokenItemSegment(seg, services))
    .filter(Boolean);

  if (parsedItems.length > 1) {
    return {
      type: 'ADD_ITEMS',
      items: parsedItems,
      raw,
    };
  }

  const single = parsedItems[0] || { item: 'Service Work', serviceId: '', qty: 1, price: '' };
  return {
    type: 'ADD_ITEM',
    item: single.item,
    serviceId: single.serviceId || '',
    qty: single.qty || 1,
    price: single.price || '',
    raw,
  };
}

/**
 * Find matching row indices in the billing table by fuzzy substring/token match.
 */
export function findMatchingBillRows(items, targetQuery) {
  const q = String(targetQuery || '').toLowerCase().trim();
  if (!q) return [];
  const qTokens = tokenizeForMatch(q);

  const exactMatches = [];
  const partialMatches = [];

  items.forEach((row, index) => {
    const desc = String(row.desc || '').toLowerCase().trim();
    if (!desc) return;
    if (desc === q) {
      exactMatches.push({ row, index });
    } else if (
      desc.includes(q) ||
      q.includes(desc) ||
      (qTokens.length > 0 && qTokens.every((t) => desc.includes(t)))
    ) {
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
    return normalizeVehicleReg(replaceDigitSequenceWords(raw));
  }

  if (fieldType === 'phone') {
    const digits = extractMobile10Digits(raw);
    return digits || raw;
  }

  if (fieldType === 'number') {
    const num = extractNumberFromSpeech(raw);
    return num !== null ? num : '';
  }

  return raw.charAt(0).toUpperCase() + raw.slice(1);
}
