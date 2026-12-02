import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateInvoiceTotals, formatINR, normalizeVehicleReg } from '../src/utils/formatters.js';
import { validateBillForSave, validateMobileNumber } from '../src/utils/validators.js';
import {
  extractMobile10Digits,
  extractNumberFromSpeech,
  findMatchingBillRows,
  formatDictatedFieldValue,
  fuzzyMatchQuickService,
  parseVoiceCommand,
} from '../src/utils/voiceParser.js';

test('Voice parser handles ADD, EDIT, REMOVE, DISCOUNT, and BILL commands', () => {
  assert.deepEqual(parseVoiceCommand('Add engine oil 450'), {
    type: 'ADD_ITEM',
    item: 'Engine Oil Change (4T)',
    serviceId: 'svc-2',
    qty: 1,
    price: '450',
    raw: 'Add engine oil 450',
  });

  assert.deepEqual(parseVoiceCommand('Add clutch roller 260'), {
    type: 'ADD_ITEM',
    item: 'Clutch Roller Set',
    serviceId: 'svc-5',
    qty: 1,
    price: '260',
    raw: 'Add clutch roller 260',
  });

  assert.deepEqual(parseVoiceCommand('Add labour charge 200'), {
    type: 'ADD_ITEM',
    item: 'Labour Charge',
    serviceId: 'svc-15',
    qty: 1,
    price: '200',
    raw: 'Add labour charge 200',
  });

  assert.deepEqual(parseVoiceCommand('Add 2 spark plug 130'), {
    type: 'ADD_ITEM',
    item: 'Spark Plug',
    serviceId: 'svc-8',
    qty: 2,
    price: '130',
    raw: 'Add 2 spark plug 130',
  });

  // Trailing quantity + fuzzy-match default rate when price is omitted
  assert.deepEqual(parseVoiceCommand('Engine oil change 430 quantity 2'), {
    type: 'ADD_ITEM',
    item: 'Engine Oil Change (4T)',
    serviceId: 'svc-2',
    qty: 2,
    price: '430',
    raw: 'Engine oil change 430 quantity 2',
  });

  assert.deepEqual(parseVoiceCommand('Spark plug 130'), {
    type: 'ADD_ITEM',
    item: 'Spark Plug',
    serviceId: 'svc-8',
    qty: 1,
    price: '130',
    raw: 'Spark plug 130',
  });

  // Uses quick-add default rate when price is NOT spoken
  assert.deepEqual(parseVoiceCommand('Add brake shoe'), {
    type: 'ADD_ITEM',
    item: 'Brake Shoe / Brake Pad',
    serviceId: 'svc-6',
    qty: 1,
    price: '220',
    raw: 'Add brake shoe',
  });

  // Multi-item sentence parsing
  assert.deepEqual(parseVoiceCommand('Engine oil 430 and spark plug 130'), {
    type: 'ADD_ITEMS',
    items: [
      { item: 'Engine Oil Change (4T)', serviceId: 'svc-2', qty: 1, price: '430' },
      { item: 'Spark Plug', serviceId: 'svc-8', qty: 1, price: '130' },
    ],
    raw: 'Engine oil 430 and spark plug 130',
  });

  // Customer / Vehicle / Mobile voice commands
  assert.deepEqual(parseVoiceCommand('Customer name Rahul'), {
    type: 'SET_CUSTOMER_NAME',
    value: 'Rahul',
    raw: 'Customer name Rahul',
  });

  assert.deepEqual(parseVoiceCommand('Vehicle number kl 03 ab 1234'), {
    type: 'SET_VEHICLE_NO',
    value: 'KL 03 AB 1234',
    raw: 'Vehicle number kl 03 ab 1234',
  });

  assert.deepEqual(parseVoiceCommand('Mobile 9 4 4 7 0 0 0 0 0 0'), {
    type: 'SET_MOBILE',
    value: '9447000000',
    raw: 'Mobile 9 4 4 7 0 0 0 0 0 0',
  });

  assert.deepEqual(parseVoiceCommand('Discount 50'), {
    type: 'SET_DISCOUNT',
    amount: '50',
    raw: 'Discount 50',
  });

  assert.deepEqual(parseVoiceCommand('Change engine oil price to 500'), {
    type: 'UPDATE_PRICE',
    targetItem: 'engine oil',
    price: '500',
    raw: 'Change engine oil price to 500',
  });

  assert.deepEqual(parseVoiceCommand('Update clutch roller to 300'), {
    type: 'UPDATE_PRICE',
    targetItem: 'clutch roller',
    price: '300',
    raw: 'Update clutch roller to 300',
  });

  assert.deepEqual(parseVoiceCommand('Change quantity to 2'), {
    type: 'UPDATE_QTY',
    targetItem: null,
    qty: 2,
    raw: 'Change quantity to 2',
  });

  assert.deepEqual(parseVoiceCommand('Change engine oil quantity to 3'), {
    type: 'UPDATE_QTY',
    targetItem: 'engine oil',
    qty: 3,
    raw: 'Change engine oil quantity to 3',
  });

  assert.deepEqual(parseVoiceCommand('Remove engine oil'), {
    type: 'REMOVE_ITEM',
    targetItem: 'engine oil',
    raw: 'Remove engine oil',
  });

  assert.deepEqual(parseVoiceCommand('Delete clutch roller'), {
    type: 'REMOVE_ITEM',
    targetItem: 'clutch roller',
    raw: 'Delete clutch roller',
  });

  assert.deepEqual(parseVoiceCommand('Add discount 50'), {
    type: 'SET_DISCOUNT',
    amount: '50',
    raw: 'Add discount 50',
  });

  assert.equal(parseVoiceCommand('Clear discount').type, 'CLEAR_DISCOUNT');
  assert.equal(parseVoiceCommand('Show total').type, 'SHOW_TOTAL');
  assert.equal(parseVoiceCommand('Save bill').type, 'SAVE_BILL');
  assert.equal(parseVoiceCommand('New bill').type, 'NEW_BILL');

  // Malayalam currency stripping
  const mlAdd = parseVoiceCommand('എൻജിൻ ഓയിൽ 450 രൂപ');
  assert.equal(mlAdd.type, 'ADD_ITEM');
  assert.equal(mlAdd.price, '450');
});

test('Fuzzy row matching finds exact and partial items safely', () => {
  const rows = [
    { id: '1', desc: 'Engine Oil Change (4T)', qty: 1, rate: '430' },
    { id: '2', desc: 'Clutch Roller Set', qty: 1, rate: '260' },
  ];
  assert.equal(findMatchingBillRows(rows, 'engine oil').length, 1);
  assert.equal(findMatchingBillRows(rows, 'clutch roller')[0].row.id, '2');
  assert.equal(findMatchingBillRows(rows, 'spark plug').length, 0);
});

test('Billing calculations and Indian formatting prevent negative drift', () => {
  const totals = calculateInvoiceTotals(
    [
      { qty: 2, rate: 450 },
      { qty: 1, rate: 260 },
      { qty: -3, rate: 100 }, // invalid negative qty ignored
    ],
    50
  );
  assert.equal(totals.subtotal, 1160);
  assert.equal(totals.appliedDiscount, 50);
  assert.equal(totals.grandTotal, 1110);
  assert.equal(formatINR(1110), '1,110.00');
  assert.equal(normalizeVehicleReg('kl 03 ab 1234'), 'KL 03 AB 1234');
});

test('Mobile and invoice validation checks work accurately', () => {
  assert.equal(validateMobileNumber('9447000000').valid, true);
  assert.equal(validateMobileNumber('+919447000000').valid, true);
  assert.equal(validateMobileNumber('1234').valid, false);
  assert.equal(
    formatDictatedFieldValue('nine four four seven zero zero zero zero zero zero', 'phone'),
    '9447000000'
  );

  // Spoken numbers & Malayalam/Hindi number conversion
  assert.equal(extractNumberFromSpeech('four fifty'), '450');
  assert.equal(extractNumberFromSpeech('ഇരുനൂറ്'), '200');
  assert.equal(extractNumberFromSpeech('पाँच सौ'), '500');
  assert.equal(extractMobile10Digits('9 4 4 7 0 0 0 0 0 0'), '9447000000');
  assert.equal(normalizeVehicleReg('kl03ab1234'), 'KL 03 AB 1234');
  assert.equal(formatDictatedFieldValue('kl zero three ab one two three four', 'vehno'), 'KL 03 AB 1234');
  assert.equal(fuzzyMatchQuickService('carburetor clean')?.name, 'Carburetor / Injector Clean');

  const valid = validateBillForSave({
    invoiceNo: 'HT-1001',
    billDate: '2026-12-02',
    custName: 'Arjun',
    custPhone: '9876543210',
    vehNo: 'KL 03 AB 1234',
    items: [{ desc: 'Engine Oil', qty: 1, rate: 450 }],
  });
  assert.equal(valid.isValid, true);
});
