const fs = require('fs');

let ls = fs.readFileSync('Frontend/src/app/components/shell/LeftSidebar.tsx', 'utf8');
ls = ls.replace(/import \{ Building2, /, 'import { '); // fix react
ls = ls.replace(/import \{ ChevronRight, Menu, LogOut, CheckSquare, Layers, /, 'import { Building2, ChevronRight, Menu, LogOut, CheckSquare, Layers, '); // fix lucide-react
fs.writeFileSync('Frontend/src/app/components/shell/LeftSidebar.tsx', ls);

