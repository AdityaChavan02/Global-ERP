const fs = require('fs');

let sql = fs.readFileSync('vendor_seed.sql', 'utf8');

// 1. Remove the Department inserts entirely because they already exist
sql = sql.replace(/-- 0\. DEPARTMENT[\s\S]*?ON CONFLICT \(id\) DO NOTHING;/m, '-- Department inserts removed');

// 2. Fix the UUIDs
sql = sql.replace(/'d100-/g, "'d1000000-");
sql = sql.replace(/'e100-/g, "'e1000000-");
sql = sql.replace(/'h100-/g, "'h1000000-");

// 3. Update department IDs in Vendor insert
sql = sql.replace(/'dept-procurement-001'/g, "'dept-procurement'");
sql = sql.replace(/'dept-it-002'/g, "'dept-it'");
sql = sql.replace(/'dept-finance-003'/g, "'dept-fin'");
sql = sql.replace(/'dept-export-004'/g, "'dept-export'");

fs.writeFileSync('vendor_seed_fixed.sql', sql);
console.log('Fixed vendor_seed.sql');
