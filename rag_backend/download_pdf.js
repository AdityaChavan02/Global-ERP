const https = require('https');
const fs = require('fs');

const url = "https://res.cloudinary.com/dfo52luqb/image/upload/v1780656383/rag_uploads/testing.pdf_6abab4dd-7997-493b-9f6a-8ef36eff06c4.pdf";
const dest = "testing_downloaded.pdf";

https.get(url, (response) => {
    if (response.statusCode === 200) {
        const file = fs.createWriteStream(dest);
        response.pipe(file);
        file.on('finish', () => {
            file.close();
            console.log("Download completed.");
        });
    } else {
        console.log(`Failed to download file. Status code: ${response.statusCode}`);
    }
}).on('error', (err) => {
    console.error(`Error: ${err.message}`);
});
