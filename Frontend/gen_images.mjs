import { readFileSync, writeFileSync } from 'fs';

const logo = readFileSync('src/imports/image-1.png').toString('base64');
const sig = readFileSync('src/imports/image-18.png').toString('base64');

const content = `// Auto-generated — do not edit manually
// Run gen_images.mjs from the Frontend directory to regenerate
export const logoBase64 = "data:image/png;base64,${logo}";
export const signatureBase64 = "data:image/png;base64,${sig}";
`;

writeFileSync('src/app/utils/offerLetterImages.ts', content);
console.log('✅ Written src/app/utils/offerLetterImages.ts');
