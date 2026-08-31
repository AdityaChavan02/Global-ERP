const fs = require('fs');
let gs = fs.readFileSync('Frontend/src/app/components/shell/GlobalSearch.tsx', 'utf8');
gs = gs.replace(/HR_MANAGEMENT_ITEMS, MY_HR_MANAGEMENT_ITEMS/, 'HR_MANAGEMENT_GROUPS, MY_HR_ITEMS');
gs = gs.replace(/\{ section: \x22HR Management\x22, items: visibleItems\(HR_MANAGEMENT_ITEMS, user\) \}/, '{ section: \x22HR Management\x22, items: visibleItems(HR_MANAGEMENT_GROUPS.flatMap(g => g.items), user) }');
gs = gs.replace(/\{ section: \x22My HR\x22, items: visibleItems\(MY_HR_MANAGEMENT_ITEMS, user\) \}/, '{ section: \x22My HR\x22, items: visibleItems(MY_HR_ITEMS, user) }');
fs.writeFileSync('Frontend/src/app/components/shell/GlobalSearch.tsx', gs);

