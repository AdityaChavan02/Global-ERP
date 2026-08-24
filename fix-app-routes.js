const fs = require('fs');
const path = require('path');
const appPath = path.join(process.cwd(), 'rag_backend', 'src', 'app.ts');
let content = fs.readFileSync(appPath, 'utf8');

const imports = `
import flagRoutes from "./routes/flag.routes";
import pmgUploadRoutes from "./routes/pmgUpload.routes";
`;

content = content.replace('import policyDocumentRoutes from "./routes/policyDocumentRoutes";', 'import policyDocumentRoutes from "./routes/policyDocumentRoutes";\n' + imports);

content = content.replace('export default app;', `app.use("/api", flagRoutes);
app.use("/api", pmgUploadRoutes);

export default app;`);

fs.writeFileSync(appPath, content);
console.log('App routes updated.');
