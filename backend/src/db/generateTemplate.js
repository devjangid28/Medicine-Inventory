// Generates the Excel import template file on disk (deliverable).
// Run: node src/db/generateTemplate.js
const XLSX = require('xlsx');
const path = require('path');
const fs = require('fs');

const HEADERS = [
  'Medicine Name', 'Generic Name', 'Category', 'Dosage', 'Manufacturer',
  'Batch Number', 'Mfg Date', 'Expiry Date', 'Purchase Price', 'Selling Price',
  'Quantity', 'Supplier', 'Invoice No', 'Purchase Date', 'Shelf Location',
];

const ws = XLSX.utils.aoa_to_sheet([
  HEADERS,
  ['Paracetamol 500', 'Paracetamol', 'Tablet', '500mg', 'Sun Pharma', 'BAT-1001', '01/01/2024', '01/01/2027', '10.50', '15.00', 100, 'MedSupply Co', 'INV-001', '15/06/2025', 'Shelf A1'],
  ['Azithromycin 500', 'Azithromycin', 'Tablet', '500mg', 'Cipla', 'AZI-2002', '01/03/2024', '01/01/2026', '38.00', '52.00', 50, 'PharmaWorld', 'INV-002', '20/06/2025', 'Shelf B2'],
]);

// set column widths for readability
ws['!cols'] = HEADERS.map(h => ({ wch: Math.max(14, h.length + 2) }));

const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, 'Medicines');

const wb2 = XLSX.utils.book_new();
const sheet2 = XLSX.utils.aoa_to_sheet([
  ['Field', 'Required', 'Description'],
  ['Medicine Name', 'Yes', 'Brand name of the medicine'],
  ['Generic Name', 'No', 'Active ingredient'],
  ['Category', 'No', 'Tablet / Syrup / Injection / Cream / etc.'],
  ['Dosage', 'No', '500mg, 10ml, etc.'],
  ['Manufacturer', 'No', 'Manufacturer name'],
  ['Batch Number', 'Yes', 'Unique manufacturing lot number. Duplicates within a medicine are merged.'],
  ['Mfg Date', 'No', 'Format DD/MM/YYYY or YYYY-MM-DD'],
  ['Expiry Date', 'Yes', 'Format DD/MM/YYYY. Already-expired batches are rejected.'],
  ['Purchase Price', 'No', 'Cost per unit (number)'],
  ['Selling Price', 'No', 'MRP per unit (number)'],
  ['Quantity', 'Yes', 'Stock received (integer, non-negative)'],
  ['Supplier', 'No', 'Supplier name'],
  ['Invoice No', 'No', 'Purchase invoice number'],
  ['Purchase Date', 'No', 'Format DD/MM/YYYY or YYYY-MM-DD'],
  ['Shelf Location', 'No', 'Where stored in the clinic'],
]);
sheet2['!cols'] = [{ wch: 20 }, { wch: 12 }, { wch: 60 }];
XLSX.utils.book_append_sheet(wb2, sheet2, 'Instructions');

const dir = path.join(__dirname, '..', '..', 'db', 'templates');
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, 'pharmacy_import_template.xlsx');
XLSX.writeFile(wb, file);
const file2 = path.join(dir, 'pharmacy_import_INSTRUCTIONS.xlsx');
XLSX.writeFile(wb2, file2);
console.log('Template written to:', file);
console.log('Instructions written to:', file2);
