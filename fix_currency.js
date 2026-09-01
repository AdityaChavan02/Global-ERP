const fs = require('fs');
const file = 'c:/Users/Aditya/Desktop/globalerp/Frontend/src/app/components/AdminDashboard.tsx';
let content = fs.readFileSync(file, 'utf8');
content = content.replace(/â‚¹/g, '₹');
fs.writeFileSync(file, content, 'utf8');
console.log('Fixed currency symbol in AdminDashboard.tsx');
