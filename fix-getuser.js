const fs = require('fs');
const path = require('path');

const trackerFile = path.join(process.cwd(), 'Frontend', 'src', 'app', 'components', 'PMGFinancialTracker.tsx');
let content = fs.readFileSync(trackerFile, 'utf8');
content = content.replace(/import \{ getUser \} from "\.\.\/utils\/auth";/g, 'import { getCurrentUser } from "../utils/auth";');
content = content.replace(/const user = getUser\(\);/g, 'const user = getCurrentUser();');
fs.writeFileSync(trackerFile, content);

const flagFile = path.join(process.cwd(), 'Frontend', 'src', 'app', 'components', 'ui', 'RightClickFlag.tsx');
let flagContent = fs.readFileSync(flagFile, 'utf8');
flagContent = flagContent.replace(/import \{ getUser \} from "\.\.\/\.\.\/utils\/auth";/g, 'import { getCurrentUser } from "../../utils/auth";');
flagContent = flagContent.replace(/const user = getUser\(\);/g, 'const user = getCurrentUser();');
fs.writeFileSync(flagFile, flagContent);

const pmgFile = path.join(process.cwd(), 'Frontend', 'src', 'app', 'components', 'PMGDashboard.tsx');
let pmgContent = fs.readFileSync(pmgFile, 'utf8');
pmgContent = pmgContent.replace(/type WarRoomTab = "master-deliverables" \| "overview"/g, 'type WarRoomTab = "master-deliverables" | "overview" | "plan90" | "plan30" | "scrum" | "www" | "billing-collection" | "premortem" | "vendor-master"');
fs.writeFileSync(pmgFile, pmgContent);

console.log("Fixed getUser and PMGDashboard type");
