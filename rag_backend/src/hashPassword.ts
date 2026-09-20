import * as bcrypt from "bcrypt";

async function generateHash() {
    const password = "123456";

    const hashedPassword = await bcrypt.hash(password, 10);

    console.log("Hashed Password:");
    console.log(hashedPassword);
}

generateHash();