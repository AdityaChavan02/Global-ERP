const fs = require('fs');
let c = fs.readFileSync('Frontend/src/app/components/chat.tsx', 'utf8');
c = c.replace(
  'title={message.text.split(".")[0] ?? "Export"}',
  'title={(message.text || "").split(".")[0] ?? "Export"}'
);
fs.writeFileSync('Frontend/src/app/components/chat.tsx', c);
console.log('patched');
